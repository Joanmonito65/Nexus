(function(root){
  'use strict';

  const sensitiveKey=/^(access.?token|refresh.?token|token|password|secret|credential|auth.?key)$/i;
  const sanitizeValue=value=>{
    const copy=(input,depth)=>{
      if(depth>24)throw new Error('Workspace settings are nested too deeply to import safely.');
      if(Array.isArray(input))return input.map(entry=>copy(entry,depth+1));
      if(input&&typeof input==='object'){
        const output={};
        for(const [key,entry] of Object.entries(input)){
          if(sensitiveKey.test(key)||key==='__proto__'||key==='prototype'||key==='constructor')continue;
          output[key]=copy(entry,depth+1);
        }
        return output;
      }
      if(typeof input==='string')return input;
      if(input===null||['number','boolean'].includes(typeof input))return input;
      return undefined;
    };
    return copy(value,0);
  };
  const sanitizeSettings=value=>!value||typeof value!=='object'||Array.isArray(value)?{}:sanitizeValue(value);

  const commit=({db,workspaceId,items,workspace,settings,replace=false,workspaceName})=>new Promise((resolve,reject)=>{
    if(!db) return reject(new Error('The local database is not connected.'));
    let tx,removedItems=[],failure=null,settled=false;
    const fail=error=>{if(settled)return;settled=true;reject(error||new Error('Workspace import transaction failed.'));};
    try{
      tx=db.transaction(['items','workspaces','meta'],'readwrite');
      const itemStore=tx.objectStore('items');
      const workspaceStore=tx.objectStore('workspaces');
      const metaStore=tx.objectStore('meta');
      const putIncoming=()=>{for(const item of items)itemStore.put(item);};
      if(replace){
        const request=itemStore.getAll();
        request.onsuccess=()=>{
          try{
            removedItems=(request.result||[]).filter(item=>item.workspaceId===workspaceId);
            for(const item of removedItems)itemStore.delete(item.id);
            putIncoming();
          }catch(error){failure=error;try{tx.abort();}catch{}}
        };
        request.onerror=()=>{failure=request.error||new Error('Existing workspace records could not be read.');try{tx.abort();}catch{}};
      }else putIncoming();
      workspaceStore.put(workspace);
      metaStore.put({key:'settings',value:settings});
      if(workspaceName!==undefined)metaStore.put({key:'workspaceName',value:workspaceName});
      tx.oncomplete=()=>{if(settled)return;settled=true;resolve({removedItems});};
      tx.onerror=()=>fail(failure||tx.error||new Error('Workspace records and settings could not be committed.'));
      tx.onabort=()=>fail(failure||tx.error||new Error('Workspace import was rolled back before completion.'));
    }catch(error){try{tx?.abort();}catch{}fail(error);}
  });

  root.NEXUSWorkspaceImport=Object.freeze({commit,sanitizeSettings,sanitizeValue});
})(typeof window!=='undefined'?window:globalThis);

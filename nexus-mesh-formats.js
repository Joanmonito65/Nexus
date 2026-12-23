/* Geometry-only OBJ, ASCII PLY and STL conversion. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.NEXUSMeshFormats=api;})(typeof globalThis!=='undefined'?globalThis:this,function(){
  'use strict';
  const fail=m=>{throw new Error(m);},maxFaces=200000,maxVertices=600000;
  const point=values=>{const p=values.map(Number);if(p.length!==3||p.some(n=>!Number.isFinite(n)||Math.abs(n)>1e20))fail('Invalid mesh vertex.');return p;};
  const check=mesh=>{
    if(!mesh.vertices.length||!mesh.faces.length)fail('Mesh must contain vertices and faces.');
    if(mesh.vertices.length>maxVertices||mesh.faces.length>maxFaces)fail('Mesh exceeds 600,000 vertices or 200,000 triangles.');
    return mesh;
  };
  const addFace=(mesh,indices)=>{
    if(indices.length<3||indices.length>1000||indices.some(i=>!Number.isInteger(i)||i<0||i>=mesh.vertices.length))fail('Invalid mesh face indices.');
    if(mesh.faces.length+indices.length-2>maxFaces)fail('Mesh exceeds 200,000 triangles.');
    for(let i=1;i+1<indices.length;i++)mesh.faces.push([indices[0],indices[i],indices[i+1]]);
  };
  const readObj=text=>{
    const mesh={vertices:[],faces:[]};
    for(const raw of text.split(/\r?\n/)){
      const line=raw.replace(/#.*/,'').trim();if(!line)continue;
      const parts=line.split(/\s+/),kind=parts.shift();
      if(kind==='v'){
        if(parts.length<3)fail('Invalid OBJ vertex.');
        const p=point(parts.slice(0,3));if(parts.length===4){const w=Number(parts[3]);if(!Number.isFinite(w)||w===0)fail('Invalid OBJ vertex weight.');for(let i=0;i<3;i++)p[i]/=w;}
        mesh.vertices.push(p);if(mesh.vertices.length>maxVertices)fail('Too many vertices.');
      }else if(kind==='f'){
        const indices=parts.map(p=>{const s=p.split('/')[0];if(!/^-?\d+$/.test(s))fail('Invalid OBJ face index.');const n=Number(s);return n<0?mesh.vertices.length+n:n-1;});addFace(mesh,indices);
      }
    }
    return check(mesh);
  };
  const readPly=text=>{
    const lines=text.replace(/\r\n?/g,'\n').split('\n');
    if(lines[0]!=='ply'||lines[1]!=='format ascii 1.0')fail('Only ASCII PLY 1.0 is supported.');
    let vertexCount=0,faceCount=0,element='',vertexProps=[],faceProps=[],end=-1;
    for(let i=2;i<lines.length;i++){
      const parts=lines[i].trim().split(/\s+/);
      if(parts[0]==='end_header'){end=i+1;break;}
      if(parts[0]==='element'){
        element=parts[1];const n=Number(parts[2]);if(!Number.isInteger(n)||n<0)fail('Invalid PLY element count.');
        if(element==='vertex')vertexCount=n;else if(element==='face')faceCount=n;else if(n)fail('Unsupported PLY element: '+element);
      }else if(parts[0]==='property'){
        if(element==='vertex'){if(parts[1]==='list')fail('PLY vertex lists are unsupported.');vertexProps.push(parts[2]);}
        else if(element==='face')faceProps.push(parts);
      }
    }
    if(end<0||vertexCount>maxVertices||faceCount>maxFaces||!['x','y','z'].every(k=>vertexProps.includes(k)))fail('Invalid or oversized PLY header.');
    if(faceProps.length!==1||faceProps[0][1]!=='list'||!['vertex_indices','vertex_index'].includes(faceProps[0][4]))fail('PLY must have one vertex-index face list.');
    const mesh={vertices:[],faces:[]};
    for(let i=0;i<vertexCount;i++){
      const row=(lines[end++]||'').trim().split(/\s+/);
      mesh.vertices.push(point(['x','y','z'].map(k=>row[vertexProps.indexOf(k)])));
    }
    for(let i=0;i<faceCount;i++){
      const row=(lines[end++]||'').trim().split(/\s+/).map(Number);
      if(!Number.isInteger(row[0])||row[0]!==row.length-1)fail('Invalid PLY face list.');addFace(mesh,row.slice(1));
    }
    return check(mesh);
  };
  const readStl=data=>{
    const bytes=data instanceof Uint8Array?data:new Uint8Array(data),view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
    const mesh={vertices:[],faces:[]};
    const triangle=points=>{if(mesh.faces.length>=maxFaces)fail('Too many STL triangles.');const n=mesh.vertices.length;mesh.vertices.push(...points);mesh.faces.push([n,n+1,n+2]);};
    if(bytes.length>=84&&84+view.getUint32(80,true)*50===bytes.length){
      const count=view.getUint32(80,true);if(count>maxFaces)fail('Too many STL triangles.');
      for(let i=0;i<count;i++){const p=84+i*50+12,points=[];for(let j=0;j<3;j++)points.push(point([0,1,2].map(k=>view.getFloat32(p+j*12+k*4,true))));triangle(points);}
    }else{
      const text=new TextDecoder('utf-8',{fatal:true}).decode(bytes),points=[];
      if(!/^\s*solid(?:\s|$)/i.test(text))fail('Invalid STL file.');
      for(const line of text.split(/\r?\n/)){const m=line.trim().match(/^vertex\s+(\S+)\s+(\S+)\s+(\S+)\s*$/i);if(m){points.push(point(m.slice(1)));if(points.length===3){triangle(points.splice(0));}}}
      if(points.length)fail('Incomplete STL triangle.');
    }
    return check(mesh);
  };
  const meshRead=(data,format)=>{
    const bytes=data instanceof Uint8Array?data:new Uint8Array(data);if(bytes.length>32*1024*1024)fail('Mesh exceeds 32 MB.');
    if(format==='stl')return readStl(bytes);
    const text=new TextDecoder('utf-8',{fatal:true}).decode(bytes).replace(/^\uFEFF/,'');
    if(format==='obj')return readObj(text);if(format==='ply')return readPly(text);return fail('Unsupported mesh format.');
  };
  const meshWrite=(mesh,format)=>{
    check(mesh);const {vertices,faces}=mesh;
    if(format==='obj')return vertices.map(p=>'v '+p.join(' ')).concat(faces.map(f=>'f '+f.map(i=>i+1).join(' '))).join('\n')+'\n';
    if(format==='ply')return 'ply\nformat ascii 1.0\nelement vertex '+vertices.length+'\nproperty float x\nproperty float y\nproperty float z\nelement face '+faces.length+'\nproperty list uchar int vertex_indices\nend_header\n'+vertices.map(p=>p.join(' ')).concat(faces.map(f=>'3 '+f.join(' '))).join('\n')+'\n';
    if(format!=='stl')return fail('Unsupported mesh output.');
    const out=new Uint8Array(84+faces.length*50),view=new DataView(out.buffer);view.setUint32(80,faces.length,true);
    for(let i=0;i<faces.length;i++){
      const [a,b,c]=faces[i].map(n=>vertices[n]),u=b.map((n,j)=>n-a[j]),v=c.map((n,j)=>n-a[j]);
      const normal=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]],length=Math.hypot(...normal);
      const values=normal.map(n=>length?n/length:0).concat(a,b,c);for(let j=0;j<12;j++)view.setFloat32(84+i*50+j*4,values[j],true);
    }
    return out;
  };
  return {meshRead,meshWrite};
});

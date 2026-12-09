/* Shared, versioned envelope for editable NEXUS presentation exports. */
(() => {
  'use strict';

  const FORMAT = 'nexus-presentation';
  const SUPPORTED_VERSIONS = new Set([1, 2]);

  const readArchive = archive => {
    if (!archive || typeof archive !== 'object' || Array.isArray(archive) ||
        archive.format !== FORMAT || !SUPPORTED_VERSIONS.has(archive.version)) {
      throw new Error('Choose a supported NEXUS presentation file.');
    }

    // Version 1 Drive exports wrapped the record in `presentation`; the editor
    // export has always used top-level fields. Accept both without dropping data.
    const source = archive.presentation && typeof archive.presentation === 'object' && !Array.isArray(archive.presentation)
      ? archive.presentation
      : archive;
    const slides = source.slides;
    if (!Array.isArray(slides) || slides.length < 1 || slides.length > 500) {
      throw new Error('The NEXUS presentation must contain between 1 and 500 slides.');
    }

    return {
      name: source.name ?? archive.name,
      theme: source.theme ?? archive.theme,
      themeMode: source.themeMode ?? archive.themeMode,
      customAccent: source.customAccent ?? archive.customAccent,
      fontFamily: source.fontFamily ?? archive.fontFamily,
      width: source.width ?? archive.width,
      height: source.height ?? archive.height,
      slides
    };
  };

  const createArchive = presentation => {
    if (!presentation || typeof presentation !== 'object' || !Array.isArray(presentation.slides)) {
      throw new Error('The presentation has no editable slide data to export.');
    }
    if (presentation.slides.length < 1 || presentation.slides.length > 500) {
      throw new Error('The NEXUS presentation must contain between 1 and 500 slides.');
    }
    return {
      format: FORMAT,
      version: 2,
      name: String(presentation.name || 'Untitled presentation'),
      theme: presentation.theme,
      themeMode: presentation.themeMode,
      customAccent: presentation.customAccent || null,
      fontFamily: presentation.fontFamily || 'modern',
      width: presentation.width,
      height: presentation.height,
      slides: presentation.slides
    };
  };

  const api = Object.freeze({ readArchive, createArchive });
  if (typeof window !== 'undefined') window.NEXUSPresentationFormat = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();

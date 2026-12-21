// Strip only optional fittings. Both versions share the same hull, hydrostatics
// and wheelhouse cameras. Offline Studio uses these exact source delimiters.
export function leanModule(source){
  const start='  /* Detailed fittings */',end='  /* End fittings */'
  const a=source.indexOf(start),b=source.indexOf(end,a+start.length)
  if(a<0&&b<0&&source.includes('/* Kestrel base */'))return source
  if(a<0||b<a)throw Error('Rebuild the Undavell module before exporting water')
  return source.slice(0,a)+'  /* Kestrel base */'+source.slice(b+end.length)
}

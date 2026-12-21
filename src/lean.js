// Strip optional scenery and trawler fittings. Both builds share the same
// hydrostatics and cameras. Offline Studio uses these exact source delimiters.
export function leanModule(source){
  // Water-only exports keep the original lightweight procedural kit.
  const begin=source.indexOf('/* Begin landscape */')
  if(begin!==-1){
    const end='/* End landscape */',at=source.indexOf(end,begin)
    if(at<0)throw Error('Incomplete scenery data')
    source=source.slice(0,begin)+source.slice(at+end.length)
  }
  const start='  /* Detailed fittings */',end='  /* End fittings */'
  const a=source.indexOf(start),b=source.indexOf(end,a+start.length)
  if(a<0&&b<0&&source.includes('/* Kestrel base */'))return source
  if(a<0||b<a)throw Error('Rebuild the Undavell module before exporting water')
  return source.slice(0,a)+'  /* Kestrel base */'+source.slice(b+end.length)
}

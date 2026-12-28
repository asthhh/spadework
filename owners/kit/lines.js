// Reads an owner's map from a table. One row per line: its path as WKT text in longitude and latitude, its depth, and
// whether only a person may answer near it. QGIS saves this with Export, CSV, geometry AS_WKT.
// Nobody knows how deep a line is? Leave the depth empty: it then counts for every hole, however shallow.
export function readLines(text) {
  const rows = parse(text), head = rows.shift().map(h => h.trim().toLowerCase());
  const col = name => head.indexOf(name), lines = [], problems = [];
  if (col('wkt') < 0 || col('depth_cm') < 0) throw new Error('The table needs the columns wkt and depth_cm.');
  rows.forEach((row, i) => {
    if (row.length === 1 && !row[0].trim()) return;
    const depth_cm = Number(row[col('depth_cm')]?.trim() || 0), person = /^(yes|true|1)$/i.test((row[col('person')] || '').trim()), note = row[col('note')] || '';
    const parts = /^\s*(?:SRID=\d+;)?\s*(MULTI)?LINESTRING\s*Z?M?\s*\((.*)\)\s*$/is.exec(row[col('wkt')] || '');
    if (!parts || !(depth_cm >= 0)) { problems.push(`Row ${i + 2}: a LINESTRING is needed, and a depth in centimetres or nothing.`); return; }
    for (const piece of parts[1] ? parts[2].split(/\)\s*,\s*\(/) : [parts[2]]) {
      const path = piece.replace(/[()]/g, '').split(',').map(p => p.trim().split(/\s+/).slice(0, 2).map(Number));
      if (path.length < 2 || path.flat().some(v => !Number.isFinite(v)) || path.some(p => Math.abs(p[0]) > 180 || Math.abs(p[1]) > 85)) problems.push(`Row ${i + 2}: corners must be longitude and latitude.`);
      else lines.push({ path, depth_cm, person, note });
    }
  });
  return { lines, problems };
}

function parse(text) {
  const rows = [[]]; let cell = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) { if (c !== '"') cell += c; else if (text[i + 1] === '"') { cell += '"'; i++; } else quoted = false; }
    else if (c === '"') quoted = true;
    else if (c === ',') { rows.at(-1).push(cell); cell = ''; }
    else if (c === '\n') { rows.at(-1).push(cell); cell = ''; rows.push([]); }
    else if (c !== '\r') cell += c;
  }
  rows.at(-1).push(cell);
  if (rows.length > 1 && rows.at(-1).length === 1 && !rows.at(-1)[0]) rows.pop();
  return rows;
}

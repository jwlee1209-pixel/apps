'use strict';
// 윈도우 실행 파일 손보기: node pe.js prepare <node.exe> <out.exe> <icon.ico> <ver> | gui <exe> | info <exe>
const fs = require('fs');

function peOffsets(b) {
  const pe = b.readUInt32LE(0x3c);
  if (b.toString('latin1', pe, pe + 4) !== 'PE\0\0') throw new Error('PE 파일이 아닙니다');
  const opt = pe + 24;
  const magic = b.readUInt16LE(opt);
  const dd = opt + (magic === 0x20b ? 112 : 96);
  return { pe, opt, magic, subsystem: opt + 68, security: dd + 8 * 4 };
}

async function prepare(src, out, ico, ver) {
  const ResEdit = require('resedit');
  const exe = ResEdit.NtExecutable.from(fs.readFileSync(src), { ignoreCert: true });
  const res = ResEdit.NtExecutableResource.from(exe);
  const icon = ResEdit.Data.IconFile.from(fs.readFileSync(ico));
  const groups = ResEdit.Resource.IconGroupEntry.fromEntries(res.entries);
  const gid = groups.length ? groups[0].id : 1;
  const glang = groups.length ? groups[0].lang : 1033;
  ResEdit.Resource.IconGroupEntry.replaceIconsForResource(res.entries, gid, glang, icon.icons.map(i => i.data));
  const vi = ResEdit.Resource.VersionInfo.fromEntries(res.entries)[0];
  const [a, b2 = 0, c = 0] = String(ver).split('.').map(Number);
  vi.setFileVersion(a, b2, c, 0);
  vi.setProductVersion(a, b2, c, 0);
  for (const l of vi.getAllLanguagesForStringValues()) {
    vi.setStringValues(l, {
      FileDescription: '길잡이 비서', ProductName: '길잡이 비서', CompanyName: '개인용', InternalName: 'gilnavi-agent',
      OriginalFilename: `길잡이비서_v${ver}.exe`, FileVersion: String(ver), ProductVersion: String(ver), LegalCopyright: '개인용 · Node.js 기반',
    });
  }
  vi.outputToResourceEntries(res.entries);
  res.outputResource(exe);
  fs.writeFileSync(out, Buffer.from(exe.generate()));
  const o = peOffsets(fs.readFileSync(out));
  const sec = fs.readFileSync(out).readUInt32LE(o.security + 4);
  if (sec !== 0) throw new Error('서명 정보가 남아 있습니다');
  console.log('prepared', out, 'icon group', gid);
}

function gui(file) {
  const b = fs.readFileSync(file);
  const o = peOffsets(b);
  b.writeUInt16LE(2, o.subsystem); // IMAGE_SUBSYSTEM_WINDOWS_GUI — 검은 창 없이 실행
  fs.writeFileSync(file, b);
  console.log('subsystem → GUI');
}

function info(file) {
  const b = fs.readFileSync(file);
  const o = peOffsets(b);
  console.log(JSON.stringify({ size: b.length, magic: o.magic.toString(16), subsystem: b.readUInt16LE(o.subsystem), certSize: b.readUInt32LE(o.security + 4),
    seaBlob: b.includes(Buffer.from('NODE_SEA_BLOB', 'utf16le')) || b.includes(Buffer.from('NODE_SEA_BLOB')),
    fuseFlipped: b.includes(Buffer.from('NODE_SEA_FUSE_fce680ab2cc467b6e072b8b5df1996b2:1')) }));
}

const [cmd, ...args] = process.argv.slice(2);
(cmd === 'prepare' ? prepare(...args) : cmd === 'gui' ? Promise.resolve(gui(...args)) : Promise.resolve(info(...args))).catch(e => { console.error(e.message); process.exit(1); });

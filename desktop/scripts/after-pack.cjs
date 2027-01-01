// Pone el icono y los metadatos al .exe de Windows sin necesitar wine (resedit es JS puro).
// Sets the Windows .exe icon and version info without wine (resedit is pure JS).
const fs = require('fs');
const path = require('path');

exports.default = async function afterPack(ctx) {
  if (ctx.electronPlatformName !== 'win32') return;
  const ResEdit = await import('resedit');
  const R = ResEdit.default ?? ResEdit;
  const exeName = `${ctx.packager.appInfo.productFilename}.exe`;
  const exePath = path.join(ctx.appOutDir, exeName);
  const exe = R.NtExecutable.from(fs.readFileSync(exePath), { ignoreCert: true });
  const res = R.NtExecutableResource.from(exe);
  const ico = R.Data.IconFile.from(fs.readFileSync(path.join(__dirname, '..', 'build', 'icon.ico')));
  const groups = R.Resource.IconGroupEntry.fromEntries(res.entries);
  const groupId = groups.length ? groups[0].id : 1;
  const lang = groups.length ? groups[0].lang : 1033;
  R.Resource.IconGroupEntry.replaceIconsForResource(res.entries, groupId, lang, ico.icons.map((i) => i.data));
  const vi = R.Resource.VersionInfo.fromEntries(res.entries)[0];
  if (vi) {
    const v = ctx.packager.appInfo.version.split('.').map(Number);
    vi.setFileVersion(v[0], v[1], v[2], 0, 1033);
    vi.setProductVersion(v[0], v[1], v[2], 0, 1033);
    vi.setStringValues({ lang: 1033, codepage: 1200 }, {
      ProductName: ctx.packager.appInfo.productName,
      FileDescription: ctx.packager.appInfo.productName,
      CompanyName: 'Dabelu',
      LegalCopyright: '© 2026 Dabelu. All rights reserved',
      OriginalFilename: exeName,
      InternalName: ctx.packager.appInfo.productName,
    });
    vi.outputToResourceEntries(res.entries);
  }
  res.outputResource(exe);
  fs.writeFileSync(exePath, Buffer.from(exe.generate()));
  console.log(`  • icon + version info → ${exeName}`);
};

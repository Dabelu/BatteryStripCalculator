// Metro no debe rastrear la carpeta de escritorio (Electron) ni los builds.
const { getDefaultConfig } = require('expo/metro-config');
const path = require('path');

const config = getDefaultConfig(__dirname);
const esc = (p) => path.resolve(__dirname, p).replace(/[/\\]/g, '[/\\\\]');
config.resolver.blockList = [
  new RegExp(`${esc('desktop')}[/\\\\].*`),
  new RegExp(`${esc('dist-web')}[/\\\\].*`),
  new RegExp(`${esc('dist-desktop')}[/\\\\].*`),
];
module.exports = config;

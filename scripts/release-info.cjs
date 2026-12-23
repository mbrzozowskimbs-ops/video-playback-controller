// Release naming rules shared by the scripts; release.yml repeats the file names in bash.
function assertVersion(version) {
  if (!/^\d+\.\d+\.\d+$/.test(version)) throw new Error('Wersja Firefox musi mieć format X.Y.Z.');
}

const assetName = (version, extension) => `video-playback-controller-${version}-firefox.${extension}`;

module.exports = { assertVersion, assetName };

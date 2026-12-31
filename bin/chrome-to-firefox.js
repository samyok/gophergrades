const manifest = require('../chrome-extension/manifest.json');
const fs = require('fs');
const exec = require('child_process').exec;

const colors = require('./lib/colors');

const DebugColor = colors.FgGray, SuccessColor = colors.FgGreen, ErrorColor = colors.FgRed;

// delete all the firefox folder content, if it exists
if (fs.existsSync('firefox-extension')) {
  fs.rmSync('firefox-extension', {recursive: true});
  console.log(DebugColor, 'Deleted firefox-extension folder');
}

// create the firefox folder
fs.mkdirSync('firefox-extension');
console.log(DebugColor, 'Created firefox-extension folder');

// copy all the chrome folder contents recursively to the firefox folder
fs.cpSync('chrome-extension', 'firefox-extension', {recursive: true});
console.log(DebugColor, 'Copied chrome-extension folder to firefox-extension folder');


// update the manifest
// Chrome-only keys: Firefox has no identity.getAuthToken, so Google sign-in
// (the only use of identity and oauth2) is hidden in this build
const {minimum_chrome_version, oauth2, ...sharedManifest} = manifest;

const firefoxManifest = {
  ...sharedManifest,
  permissions: manifest.permissions.filter((permission) => permission !== 'identity'),
  background: {
    scripts: ['settings.js', 'background.js'],
  }, browser_specific_settings: {
    gecko: {
      id: "firefox@umn.lol",
      // the first Firefox that runs a content script in the page's own world,
      // which sidebar/campus.js needs
      strict_min_version: "128.0"
    }
  }
}

fs.writeFileSync('firefox-extension/manifest.json', JSON.stringify(firefoxManifest, null, 2));
console.log(DebugColor, 'Updated manifest.json');


console.log("\n");
console.log(SuccessColor, 'Successfully converted chrome-extension to firefox-extension\n');
console.log(SuccessColor, 'Running firefox-extension...\n');


const runFirefox = () => {
  exec('web-ext run -s firefox-extension --start-url https://schedulebuilder.umn.edu', (err, stdout, stderr) => {
    if (err) {
      console.log(ErrorColor, 'Failed to run firefox-extension');
      console.log(err.message);
      return;
    }
    console.log(SuccessColor, 'Successfully ran firefox-extension');
  });
};

// check if web-ext is installed on path
// if not, install it before running it

exec('web-ext --version', (err, stdout, stderr) => {
  if (!err) {
    console.log(DebugColor, 'web-ext found on path');
    runFirefox();
    return;
  }
  console.log(DebugColor, 'web-ext not found on path. Installing...');
  exec('npm install --global web-ext', (err, stdout, stderr) => {
    if (err) {
      console.log(ErrorColor, 'Failed to install web-ext. Please install it manually.');
      console.log(err.message);
      return;
    }
    console.log(SuccessColor, 'Successfully installed web-ext');
    runFirefox();
  });
});

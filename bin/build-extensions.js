const fs = require("fs");
const exec = require("child_process").exec;
const colors = require("./lib/colors");

// zip does not create the folder it writes to
fs.mkdirSync("web-ext-artifacts", { recursive: true });

exec(
  "web-ext build -s firefox-extension/ --overwrite-dest",
  (err, stdout, stderr) => {
    if (err) {
      console.log(colors.FgRed, "Failed to build firefox-extension");
      console.log(err.message, stdout);
      return;
    }
    console.log(stdout);
    console.log(colors.FgGreen, "Successfully built firefox-extension\n");
  }
);

// zip the chrome extension folder for distribution

exec(
  "zip -r -FS web-ext-artifacts/chrome-extension.zip chrome-extension",
  (err, stdout, stderr) => {
    if (err) {
      console.log(colors.FgRed, "Failed to zip chrome-extension");
      // zip reports its errors on stdout, web-ext on stderr (in err.message)
      console.log(err.message, stdout);
      return;
    }
    console.log(colors.FgGreen, "Successfully zipped chrome-extension\n");
  }
);

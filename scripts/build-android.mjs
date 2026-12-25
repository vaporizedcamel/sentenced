import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, realpathSync, rmSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import { root } from "./corpus.mjs";

const sdk = process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT;
if (!sdk) throw new Error("Set ANDROID_HOME to the Android SDK directory.");
const tools = resolve(sdk, "build-tools", process.env.ANDROID_BUILD_TOOLS_VERSION || "36.0.0");
const androidJar = resolve(sdk, "platforms/android-34/android.jar");
if (!existsSync(androidJar) || !existsSync(join(tools, "lib/d8.jar"))) {
  throw new Error("Install Android SDK Platform 34 and Build Tools 36.0.0 (or set ANDROID_BUILD_TOOLS_VERSION).");
}

const output = join(root, "dist/android/apk");
mkdirSync(output, { recursive: true });
const outPath = realpathSync(output);
const work = mkdtempSync(join(outPath, "build-"));
const obj = join(work, "classes"), dex = join(work, "dex");
const resources = join(work, "resources.zip"), classes = join(work, "classes.jar");
const unsigned = join(work, "unsigned.apk"), aligned = join(work, "aligned.apk");
const debugKey = join(output, "debug.keystore"), apk = join(output, "Sentenced-debug.apk");
const suffix = process.platform === "win32" ? ".exe" : "";
const android = name => join(tools, name + suffix);
const jdk = name => process.env.JAVA_HOME ? join(process.env.JAVA_HOME, "bin", name + suffix) : name;
const configuration = process.argv[2] ? resolve(process.argv[2]) : null;

function run(file, args, cwd = root) {
  const result = spawnSync(file, args, { cwd, stdio: "inherit" });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`${file} exited with status ${result.status}.`);
}

try {
  mkdirSync(obj);
  mkdirSync(dex);
  run(process.execPath, ["scripts/build.mjs", ...(configuration ? [configuration] : [])]);
  run(android("aapt2"), ["compile", "--dir", "android/res", "-o", resources]);
  run(android("aapt2"), ["link", "-I", androidJar, "--manifest", "android/AndroidManifest.xml",
    "-A", "dist/android/assets", "-o", unsigned, resources]);
  run(jdk("javac"), ["-Xlint:-options", "-source", "8", "-target", "8", "-bootclasspath", androidJar,
    "-d", obj, "android/src/app/sentenced/MainActivity.java"]);
  run(jdk("jar"), ["cf", classes, "-C", obj, "."]);
  run(jdk("java"), ["-cp", join(tools, "lib/d8.jar"), "com.android.tools.r8.D8",
    "--min-api", "24", "--lib", androidJar, "--output", dex, classes]);
  run(android("aapt"), ["add", unsigned, "classes.dex"], dex);
  run(android("zipalign"), ["-f", "-p", "4", unsigned, aligned]);
  if (!existsSync(debugKey)) {
    run(jdk("keytool"), ["-genkeypair", "-keystore", debugKey, "-storepass", "android",
      "-keypass", "android", "-alias", "androiddebugkey", "-keyalg", "RSA", "-keysize", "2048",
      "-validity", "3650", "-dname", "CN=Sentenced Debug"]);
  }
  const signer = join(tools, "lib/apksigner.jar");
  run(jdk("java"), ["-jar", signer, "sign", "--ks", debugKey, "--ks-pass", "pass:android",
    "--key-pass", "pass:android", "--ks-key-alias", "androiddebugkey", "--out", apk, aligned]);
  run(jdk("java"), ["-jar", signer, "verify", apk]);
  console.log("Built dist/android/apk/Sentenced-debug.apk");
} finally {
  const realWork = realpathSync(work);
  const child = relative(outPath, realWork);
  if (dirname(realWork) !== outPath || !child.startsWith("build-") || child.includes(sep)) {
    throw new Error(`Unexpected build directory: ${realWork}`);
  }
  rmSync(realWork, { recursive: true });
}

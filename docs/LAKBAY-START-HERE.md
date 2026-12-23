# Lakbay: your guide from zip file to phone app

This guide is for you, the owner of Lakbay. It takes you from the backup zip to the Lakbay app installed on your phone, using another computer. No programming knowledge is needed if you let an AI assistant (Codex or Claude) do the technical steps.

## What you have

- **`Lakbay-source-changes.zip`** in `OneDrive - State Farm\Application\Lakbay`. It saves itself automatically while you work with Claude on the first computer.
- Inside it:
  - **`START-HERE.md`**: this guide.
  - **`README.txt`**: a short note about the zip.
  - **`lakbay-changes.patch`**: all of Lakbay's changes in one file.
  - **`files/`**: the same changed files, in their folders. `files/docs/LAKBAY-HANDOFF.md` is the technical guide for the assistant.
- The zip holds only Lakbay's changes, about 2 MB. The rest of the app comes from the free CoMaps project, which the steps below download.

**Important:** the app has never been built yet. The first build will probably need a few fixes. That is normal, and the assistant can do them.

## What the other computer needs

- Windows 10/11, macOS or Linux. Linux (Ubuntu) is the easiest.
- **At least 30 GB of free disk space.**
- A good internet connection; it downloads about 5–10 GB.
- Permission to install programs (administrator rights).
- About 2–3 hours for the first time: about 1 hour to install the tools, then 30–60 minutes for the first build, plus time for any fixes.

## Step 1. Copy the zip to the other computer

1. Open OneDrive on the other computer, or download the zip from the OneDrive website.
2. Copy `Lakbay-source-changes.zip` into a new folder, for example `Documents\Lakbay-build`.
3. Extract it: right-click it and choose **Extract All**.

## Step 2. Let an AI assistant build it (easiest)

Open Codex or Claude Code in that folder and paste this message:

> Read START-HERE.md and files/docs/LAKBAY-HANDOFF.md in this folder. Rebuild the full Lakbay source from the CoMaps release and the patch, install the Android build tools it needs, build the Lakbay APK, and run the tests. When the build fails, fix the code without removing features, and explain each fix in simple words. Do not push anything to the CoMaps project. Tell me where the finished APK file is.

The assistant will ask before installing programs. When it finishes, it tells you where the APK is. It is usually a file named like `Lakbay-…-web-release.apk`.

## Step 2 (alternative). Do it yourself

Follow sections 1–3 of `files/docs/LAKBAY-HANDOFF.md`. They list every command, in order. On Windows, first install Ubuntu through WSL: open PowerShell as administrator, run `wsl --install`, restart, then type the commands in the Ubuntu window.

## Step 3. Install the APK on your phone

1. Copy the APK to your phone, by USB cable, Google Drive, OneDrive, or a Cloudflare download link.
2. Open the APK file on the phone.
3. If Android asks, allow **Install unknown apps** for the app you opened it with (for example Files or Chrome).
4. Tap **Install**, then **Open**.
5. Allow **precise location** when Lakbay asks.

## Step 4. First test on the phone

1. Connect to Wi-Fi, open **Download Maps** and download the Manila map (170 MB), or your own region.
2. Turn on **airplane mode** (keep location on) and search for a place. That confirms the app works offline.
3. Plan a short car or motorcycle route and start navigation. Check the voice and the next-turn arrow.
4. Try the new features:
   - **Route choices**
   - **When you leave the route**, by missing a turn on purpose in a safe place
   - **Traffic in Google Maps**
   - **Trip pace** and **Speak trip status**
   - **I parked here**
   - **Ride summary**
   - **Light, Dark and System appearance**

The full checklist is in `files/LAKBAY.md`, under **Verify offline navigation**. Note anything that looks wrong and tell the assistant.

## Step 5. Keep the work in your own private GitHub repository (optional)

1. On github.com, signed in with your **personal** account, click **New repository**.
2. Give it a name such as `lakbay`, choose **Private**, and don't add a README.
3. Ask the assistant to "push the Lakbay source to my new private repository as one fresh commit". Section 5 of the handoff guide has the exact commands.
4. On the repository page, open **Actions**, choose **Lakbay Android Build** and click **Run workflow**. GitHub builds the APK for you, and you download it from the finished run under **Artifacts**.

Never send the code to the CoMaps project itself; Lakbay is your own fork.

## Keep these safe

- **The signing key:** if you plan to share Lakbay or update it later, the assistant should create a release signing key. Back up that key file and its password somewhere safe. Without it, a future version can't install over the old one; you'd have to uninstall first and lose saved data.
- **The zip in OneDrive:** it's your backup of all of Lakbay's changes.

## If something goes wrong

- **The build fails:** that's expected the first time. Give the assistant the error message; it knows which files to check first (section 4 of the handoff guide).
- **The APK won't install:** check that **Install unknown apps** is allowed. If an older Lakbay with a different signature is installed, uninstall it first.
- **The app crashes or something looks wrong:** describe what you did and what happened, and give the assistant a screenshot.

"""Saves Lakbay's source changes as a small zip, for a backup copy outside the project folder.

The zip holds one git patch of every change against the CoMaps base release, the changed files in their
folders, and a README. It is rewritten only when the changes differ from the last saved zip.

Run:  python tools/backup_changes.py [destination folder]
"""
import hashlib
import io
import os
import pathlib
import subprocess
import sys
import zipfile

REPO = pathlib.Path(__file__).resolve().parent.parent
BASE = "fd11cc6"  # CoMaps v2026.11.07-16
BASE_TAG = "v2026.11.07-16"
DEFAULT_DEST = pathlib.Path.home() / "OneDrive - State Farm" / "Application" / "Lakbay"
ZIP_NAME = "Lakbay-source-changes.zip"
# Local tooling and outputs that aren't part of the app.
EXCLUDE = (".claude/", "dist/", "tools/ride_preview/out/")

README = f"""Lakbay source changes (saved automatically; not built or tested on a phone yet)

Owner: open START-HERE.md for the step-by-step guide from this zip to the app on your phone.
Assistants and developers: read files/docs/LAKBAY-HANDOFF.md to rebuild the source, build the APK and check it.

Base: CoMaps release {BASE_TAG} (commit {BASE})
https://codeberg.org/comaps/comaps/releases/tag/{BASE_TAG}

- lakbay-changes.patch  Every Lakbay change against that release, including new files and icons.
- changed-files.txt     The files the patch adds or changes.
- files/                The same files as they are now, in their folders.

Rebuild the full source:
  git clone --depth 1 --branch {BASE_TAG} https://codeberg.org/comaps/comaps.git lakbay
  cd lakbay
  git apply --whitespace=nowarn lakbay-changes.patch

Then see LAKBAY.md to build the app.
"""


def git(*args, ok_codes=(0,), need_output=False):
    # Stop on any git failure. A failed command returns empty or partial output, and saving that would
    # replace a good backup with an incomplete one. Exiting here leaves the existing zip untouched.
    # need_output: treat empty output as a failure too (see the --no-index call below).
    result = subprocess.run(["git", *args], cwd=REPO, capture_output=True, check=False)
    if result.returncode not in ok_codes or (need_output and not result.stdout):
        err = result.stderr.decode("utf-8", "replace").strip()
        print(f"Error: 'git {' '.join(args)}' failed (exit code {result.returncode}). Backup not saved.", file=sys.stderr)
        if err:
            print(err, file=sys.stderr)
        sys.exit(1)
    return result.stdout


def keep(path):
    return path and not path.startswith(EXCLUDE)


def main():
    dest = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else DEFAULT_DEST
    # Tracked changes, from the working tree to the base release. Uses git's file status cache, so it is quick.
    # --ignore-submodules=dirty still includes a changed submodule commit (gitlink), but ignores local edits or
    # untracked files inside a submodule's own folder, which aren't part of Lakbay's changes.
    tracked = [p for p in git("diff", "--ignore-submodules=dirty", "--name-only", BASE).decode("utf-8").splitlines()
               if keep(p)]
    untracked = [p for p in git("ls-files", "--others", "--exclude-standard").decode("utf-8").splitlines() if keep(p)]

    patch = io.BytesIO()
    if tracked:
        patch.write(git("diff", "--ignore-submodules=dirty", "--binary", BASE, "--", *tracked))
    for path in untracked:
        # --no-index diffs exit with 1 when files differ (always the case for a new file), but git also uses
        # exit 1 for errors such as a file it can't open. A real diff always prints at least a header, even for
        # an empty file, so exit 1 with no diff output is a failure. Stderr can't be the test: it carries
        # harmless "LF will be replaced by CRLF" warnings.
        patch.write(git("diff", "--no-index", "--binary", "/dev/null", path, ok_codes=(0, 1), need_output=True))
    patch_bytes = patch.getvalue()

    names = sorted(p for p in set(tracked + untracked) if (REPO / p).is_file())
    digest = hashlib.sha256(patch_bytes).hexdigest()
    target = dest / ZIP_NAME
    stamp = dest / (ZIP_NAME + ".sha256")
    if target.exists() and stamp.exists() and stamp.read_text().strip() == digest:
        print("Lakbay backup is up to date:", target)
        return

    dest.mkdir(parents=True, exist_ok=True)
    partial = dest / (ZIP_NAME + ".part")
    with zipfile.ZipFile(partial, "w", zipfile.ZIP_DEFLATED) as z:
        z.writestr("README.txt", README)
        # The owner's guide sits at the top of the zip so it is the first thing seen after extracting.
        guide = REPO / "docs" / "LAKBAY-START-HERE.md"
        if guide.is_file():
            z.write(guide, "START-HERE.md")
        z.writestr("lakbay-changes.patch", patch_bytes)
        z.writestr("changed-files.txt", "\n".join(names) + "\n")
        for name in names:
            z.write(REPO / name, "files/" + name)
    os.replace(partial, target)
    stamp.write_text(digest + "\n")
    print(f"Saved Lakbay backup ({len(names)} files, {target.stat().st_size // 1024} KB):", target)


if __name__ == "__main__":
    main()

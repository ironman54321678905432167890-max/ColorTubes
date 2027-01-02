COLOR TUBES - Ball Sort Puzzle (v1.1)
=====================================

WHAT CHANGED IN v1.1
- Every level is guaranteed solvable. Each level is built from its own solution.
- Coins are paid once per level. Replaying a cleared level pays nothing extra
  (only a better star rating pays a small bonus).
- UNDO, RESTART and TUBE cannot corrupt the board while a ball is flying.
- Adding or removing an extra tube is part of UNDO history.
- Hints are progressive: the first tap shows the source tube, the second tap
  shows the destination. The move always keeps the level solvable.
- New: daily puzzle, pause button, timer, short tutorial, local stats,
  achievements, backup/restore text, share result, pinch zoom.
- Sparkles, glints and glow on balls and tubes are much stronger.
- Leaderboard removed (it showed fake players). STATS shows your own progress.
- Creator contact is unchanged.

KEEP PROGRESS WHEN UPDATING (one-time signing setup)
Android only installs an update if it is signed with the same key as the old app.
1. Create a keystore on your PC:
   keytool -genkeypair -v -keystore release.keystore -alias colortubes -keyalg RSA -keysize 2048 -validity 10000
2. Turn it into text (for the GitHub secret):
   Linux/Mac: base64 -w0 release.keystore
   Windows:   certutil -encode release.keystore release.b64  (copy the lines between the BEGIN/END lines)
3. GitHub > Settings > Secrets and variables > Actions, add four secrets:
   KEYSTORE_B64, KEYSTORE_PASSWORD, KEY_ALIAS (colortubes), KEY_PASSWORD
4. Keep release.keystore and the passwords safe. If they are lost, the next
   update cannot install over the old app and users must reinstall.
versionCode comes from GITHUB_RUN_NUMBER, so each build is newer than the last.

FOLDER STRUCTURE
ColorTubes/
  .github/workflows/build.yml          <- builds the APK automatically
  android/
    settings.gradle, build.gradle
    app/build.gradle                   <- signing + versionCode
    app/src/main/AndroidManifest.xml
    app/src/main/java/com/example/colortubes/MainActivity.java
    app/src/main/assets/index.html     <- screens, layout, CSS
    app/src/main/assets/logic.js       <- rules, level generator, hint solver
    app/src/main/assets/game.js        <- game state, rewards, effects
    app/src/main/assets/app_logo.png, creator.jpg, bg_lab.png

TUNING (no rebuild of the logic needed to read these)
- logic.js > levelConfig(lv): colors, empty tubes and steps for each level.
  Colors go up to 12 (levels 28+). Level 31+ starts with 1 empty tube.
- logic.js > dailyConfig(): colors for the daily puzzle.
- game.js > FREE_HINTS, START_UNDO, START_EXTRA: hint and helper budgets.
- game.js > checkWin(): star thresholds and coin rewards.

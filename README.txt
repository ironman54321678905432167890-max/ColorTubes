COLOR TUBES - Ball Sort Puzzle
==============================

FOLDER STRUCTURE (ye sab GitHub par jayega):

ColorTubes/
  .github/workflows/build.yml          <- APK banane ka automatic setup
  android/
    settings.gradle
    build.gradle
    app/
      build.gradle
      src/main/
        AndroidManifest.xml
        java/com/example/colortubes/MainActivity.java
        assets/index.html               <- GAME YAHAN HAI (saara game logic)


STEP BY STEP (GitHub par upload karne ka tarika)
------------------------------------------------
1. GitHub par account banayein (github.com), agar pehle se nahin hai.
2. "New repository" par click karein. Naam: ColorTubes. Public ya Private, dono chalega.
3. Repository kholein, "uploading an existing file" par click karein.
4. Poora ColorTubes folder khol kar saari files aur folders (.github bhi)
   drag-and-drop karein. Note: zip ko pehle extract kar lein.
   (Agar .github folder dikhe na, to GitHub par "Add file > Create new file" se
   path .github/workflows/build.yml likh kar content paste kar dein.)
5. "Commit changes" par click karein.
6. Upar "Actions" tab kholein. "Build APK" workflow apne aap chalega.
   Nahin chale to "Build APK" par click karke "Run workflow" dabayein.
7. Lagbhag 3-5 minute mein workflow green tick dikhayega.
8. Us run par click karein, neeche "Artifacts" mein "ColorTubes-APK" milega.
   Download karein, zip khol kar app-debug.apk nikal lein.
9. APK ko phone mein bhejein aur install karein.
   Phone mein "Unknown apps install" ki permission deni padegi.


GAME KA NAAM / CREDIT BADALNA
-----------------------------
- Game ka naam: android/app/src/main/AndroidManifest.xml mein android:label="Color Tubes"
- Game ke andar ka title: android/app/src/main/assets/index.html mein <title> aur "Level" text.


GAME KI SETTINGS (index.html ke andar)
--------------------------------------
- CAP        : ek tube mein kitni balls (default 4)
- UNDO_MAX   : ek level mein kitni baar undo (default 5)
- EXTRA_MAX  : ek level mein kitne extra tubes (default 2)
- COLORS     : rang ki list. Yahan se rang badal sakte hain.
- makeLevel  : level kaise badhe (rang ki sankhya level ke saath badhti hai).

﻿// outline-all-text.jsx
// ממיר את כל הטקסטים במסמך האינדיזיין הפתוח לצורות (Create Outlines), לקראת דפוס.
//
// השינויים נעשים על המסמך הפתוח עצמו, והוא נשמר תוך כדי (כל 20 מסגרות),
// כך שאם אינדיזיין נתקע ונסגר, ההתקדמות לא הולכת לאיבוד.
//
// אם אינדיזיין נתקע על מסגרת מסוימת: סוגרים אותו בכוח, פותחים שוב את המסמך
// ומריצים שוב. הסקריפט ממשיך מאיפה שעצר ומדלג אוטומטית על המסגרת שגרמה לתקיעה.
// בסוף מוצגת רשימת המסגרות שדולגו, כדי לטפל בהן ידנית.
//
// קבצי עזר נשמרים על שולחן העבודה:
//   outline-log.txt   - יומן הריצה האחרונה
//   outline-skip.txt  - מסגרות שגרמו לתקיעה ושיש לדלג עליהן

#target indesign

var SAVE_EVERY = 20;

(function () {
    if (app.documents.length === 0) {
        alert("אין מסמך פתוח.");
        return;
    }

    var doc = app.activeDocument;

    if (!doc.saved) {
        alert("יש לשמור את המסמך פעם אחת לפני ההרצה (File > Save).");
        return;
    }

    var desk = Folder.desktop.fsName;
    var pendingFile = new File(desk + "/outline-pending.txt");
    var skipFile = new File(desk + "/outline-skip.txt");
    var logFile = new File(desk + "/outline-log.txt");

    // אם הריצה הקודמת נתקעה, המסגרת שהייתה בטיפול עוברת לרשימת הדילוג
    var stuck = readText(pendingFile);
    if (stuck) {
        appendText(skipFile, stuck);
        pendingFile.remove();
    }
    var skip = parseSkip(readText(skipFile), doc.name);

    var msgStart = "הסקריפט ימיר את כל הטקסטים במסמך הזה לצורות.\n" +
        "השינוי נעשה על הקובץ עצמו, והוא נשמר תוך כדי.\n";
    if (skip.count > 0) {
        msgStart += "\nידלג על " + skip.count + " מסגרות שגרמו לתקיעה בריצה קודמת.\n";
    }
    if (!confirm(msgStart + "\nלהמשיך?")) {
        return;
    }

    var report = { outlined: 0, failed: [], skipped: [], overset: 0, left: 0 };

    var oldRedraw = app.scriptPreferences.enableRedraw;
    var oldPreflight = null;
    app.scriptPreferences.enableRedraw = false;
    try { oldPreflight = app.preflightOptions.preflightOff; app.preflightOptions.preflightOff = true; } catch (e) {}

    try {
        outlineAll(doc, report, skip, pendingFile, logFile);
    } finally {
        app.scriptPreferences.enableRedraw = oldRedraw;
        try { if (oldPreflight !== null) { app.preflightOptions.preflightOff = oldPreflight; } } catch (e) {}
    }

    doc.save();

    var msg = "הסתיים, והמסמך נשמר.\n\n" +
        "מסגרות שהומרו בריצה הזו: " + report.outlined + "\n";
    if (report.skipped.length > 0) {
        msg += "\nדולגו (גרמו לתקיעה, יש להמיר ידנית או להחליף בתמונה):\n" +
            report.skipped.slice(0, 15).join("\n") +
            (report.skipped.length > 15 ? "\n..." : "") + "\n";
    }
    if (report.failed.length > 0) {
        msg += "\nלא הצליח להמיר (" + report.failed.length + "):\n" +
            report.failed.slice(0, 15).join("\n") +
            (report.failed.length > 15 ? "\n..." : "") + "\n";
    }
    if (report.overset > 0) {
        msg += "\nאזהרה: ב-" + report.overset +
            " טקסטים היה טקסט עודף (Overset) שלא נכנס למסגרת. הטקסט העודף לא הומר.\n";
    }
    if (report.left > 0) {
        msg += "\nנשארו " + report.left +
            " טקסטים חיים במסמך (כולל המסגרות שדולגו). כדאי לבדוק אותם ידנית.\n";
    }
    alert(msg);

    // אם לא נשארו מסגרות שדולגו, מנקים את רשימת הדילוג
    if (report.skipped.length === 0 && skipFile.exists) { skipFile.remove(); }
})();

function outlineAll(doc, report, skip, pendingFile, logFile) {
    var i, j;

    // פתיחת שכבות נעולות/מוסתרות (ושחזור בסוף)
    var layerStates = [];
    for (i = 0; i < doc.layers.length; i++) {
        var L = doc.layers[i];
        layerStates.push({ layer: L, locked: L.locked, visible: L.visible });
        L.locked = false;
        L.visible = true;
    }

    // איסוף כל המסגרות של כל הסיפורים (כולל עמודי מאסטר, קבוצות וטקסט על נתיב).
    // מסגרות משורשרות מעובדות מהאחרונה לראשונה, כדי שהטקסט לא יזרום מחדש.
    var containers = [];
    for (i = doc.stories.length - 1; i >= 0; i--) {
        var story = doc.stories[i];
        if (story.overflows) { report.overset++; }
        var tc = story.textContainers;
        for (j = tc.length - 1; j >= 0; j--) {
            containers.push(tc[j]);
        }
    }

    // חלון התקדמות
    var win = new Window("palette", "ממיר טקסט לצורות...");
    win.alignChildren = "fill";
    var bar = win.add("progressbar", undefined, 0, containers.length);
    bar.preferredSize.width = 350;
    var label = win.add("statictext", undefined, "0 / " + containers.length);
    var detail = win.add("statictext", undefined, "", { multiline: true });
    detail.preferredSize.height = 40;
    win.show();

    writeText(logFile, "outline-all-text log: " + doc.name);

    var sinceSave = 0;

    for (i = 0; i < containers.length; i++) {
        var c = containers[i];
        try {
            if (!c.isValid) { continue; }
            if (c.texts.length === 0 || c.texts[0].characters.length === 0) { continue; }

            var info = describe(c);

            if (skip.ids[String(c.id)]) {
                report.skipped.push(info);
                continue;
            }

            bar.value = i;
            label.text = (i + 1) + " / " + containers.length;
            detail.text = info;
            win.update();

            // רישום המסגרת לפני ההמרה: אם אינדיזיין ייתקע כאן,
            // בהרצה הבאה המסגרת הזו תדולג
            writeText(pendingFile, doc.name + "\t" + c.id + "\t" + info);
            appendText(logFile, (i + 1) + " / " + containers.length + "  " + info);

            try { if (c.locked) { c.locked = false; } } catch (e3) {}
            c.texts[0].createOutlines(true); // true = מחיקת הטקסט המקורי
            report.outlined++;

            pendingFile.remove();

            sinceSave++;
            if (sinceSave >= SAVE_EVERY) {
                detail.text = "שומר...";
                win.update();
                doc.save();
                sinceSave = 0;
            }
        } catch (e) {
            if (pendingFile.exists) { pendingFile.remove(); }
            var where = "";
            try { where = describe(c); } catch (e2) {}
            report.failed.push(where + ": " + e.message);
        }
    }

    win.close();
    appendText(logFile, "DONE");

    // ספירת טקסט שנשאר
    for (i = 0; i < doc.stories.length; i++) {
        try {
            if (doc.stories[i].characters.length > 0) { report.left++; }
        } catch (e) {}
    }

    // שחזור מצב השכבות
    for (i = 0; i < layerStates.length; i++) {
        try {
            layerStates[i].layer.visible = layerStates[i].visible;
            layerStates[i].layer.locked = layerStates[i].locked;
        } catch (e) {}
    }
}

// תיאור קצר של מסגרת: עמוד + תחילת הטקסט
function describe(c) {
    var where = "מחוץ לעמוד";
    try { if (c.parentPage) { where = "עמוד " + c.parentPage.name; } } catch (e) {}
    var txt = "";
    try { txt = String(c.texts[0].contents).replace(/[\r\n\t]+/g, " ").substr(0, 40); } catch (e) {}
    return where + ": \"" + txt + "\"";
}

// רשימת הדילוג: שורות בפורמט "שם מסמך <טאב> מזהה מסגרת <טאב> תיאור"
function parseSkip(text, docName) {
    var result = { ids: {}, count: 0 };
    if (!text) { return result; }
    var lines = text.split(/\r?\n/);
    for (var i = 0; i < lines.length; i++) {
        var parts = lines[i].split("\t");
        if (parts.length >= 2 && parts[0] === docName && !result.ids[parts[1]]) {
            result.ids[parts[1]] = true;
            result.count++;
        }
    }
    return result;
}

function readText(f) {
    if (!f.exists) { return ""; }
    f.encoding = "UTF-8";
    f.open("r");
    var s = f.read();
    f.close();
    return s.replace(/\s+$/, "");
}

function writeText(f, s) {
    f.encoding = "UTF-8";
    f.open("w");
    f.writeln(s);
    f.close();
}

function appendText(f, s) {
    f.encoding = "UTF-8";
    f.open("a");
    f.writeln(s);
    f.close();
}

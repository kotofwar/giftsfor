/*  itsme – light page protection (right click / devtools keys / selection)
    It cannot really hide the source, but it stops the casual "F12 peek".  */
(function () {
    if (window.__vtProtect) return;
    window.__vtProtect = true;

    // no text selection outside form fields
    var st = document.createElement('style');
    st.textContent = 'body{-webkit-user-select:none;-moz-user-select:none;-ms-user-select:none;user-select:none}' +
                     'input,textarea,select{-webkit-user-select:text;user-select:text}' +
                     'img{-webkit-user-drag:none;-khtml-user-drag:none}';
    document.head.appendChild(st);

    // right click
    document.addEventListener('contextmenu', function (e) {
        var t = e.target;
        if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA')) return; // allow paste/autofill
        e.preventDefault();
    });

    // selection start outside fields
    document.addEventListener('selectstart', function (e) {
        var t = e.target;
        if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA')) return;
        e.preventDefault();
    });

    // devtools / view-source / save shortcuts
    var warned = false;
    document.addEventListener('keydown', function (e) {
        var k = (e.key || '').toLowerCase();
        var devtools = (e.key === 'F12') ||
                       (e.ctrlKey && e.shiftKey && (k === 'i' || k === 'j' || k === 'c')) ||
                       (e.metaKey && e.altKey && (k === 'i' || k === 'j' || k === 'c'));
        var source   = (e.ctrlKey || e.metaKey) && (k === 'u' || k === 's');
        if (devtools || source) {
            e.preventDefault();
            if (!warned) {
                warned = true;
                try { console.log('%citsme®', 'font:bold 18px sans-serif;color:#0b53a6'); } catch (x) {}
            }
        }
    }, true);

    // simple devtools size check → tiny watermark in the console
    var t0 = performance.now();
    setInterval(function () {
        var w = window.outerWidth - window.innerWidth > 160;
        var h = window.outerHeight - window.innerHeight > 160;
        if ((w || h) && !window.__vtDevOpen && performance.now() - t0 > 3000) {
            window.__vtDevOpen = true;
            try { console.log('%cdevtools open', 'color:#0b53a6'); } catch (x) {}
        }
    }, 1500);
})();

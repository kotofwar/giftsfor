/* panel theme toggle (dark / light) — applied before paint */
(function(){
    var KEY = 'panelTheme';

    function apply(t){ if(t === 'light'){ document.documentElement.classList.add('theme-light'); } else { document.documentElement.classList.remove('theme-light'); } }
    function current(){ return document.documentElement.classList.contains('theme-light') ? 'light' : 'dark'; }

    var saved = null;
    try { saved = localStorage.getItem(KEY); } catch(e){}
    apply(saved === 'light' ? 'light' : 'dark');

    function paint(btn){
        var light = current() === 'light';
        var ic = btn.querySelector('i'); if(ic) ic.className = 'fa-solid ' + (light ? 'fa-moon' : 'fa-sun') + ' me-1';
        var sp = btn.querySelector('.theme-label'); if(sp) sp.textContent = light ? ' Dark' : ' Light';
    }

    document.addEventListener('DOMContentLoaded', function(){
        var navs = document.querySelectorAll('.navbar-nav');
        var nav  = navs.length ? navs[navs.length - 1] : null;

        var a = document.createElement('a');
        a.className = 'nav-link';
        a.href = '#';
        a.id = 'themeToggle';
        a.title = 'Switch theme';
        a.innerHTML = '<i class="fa-solid fa-sun me-1"></i><span class="theme-label"> Light</span>';
        a.addEventListener('click', function(e){
            e.preventDefault();
            var nxt = current() === 'light' ? 'dark' : 'light';
            apply(nxt);
            try { localStorage.setItem(KEY, nxt); } catch(err){}
            paint(a);
        });

        if( nav ){
            var li = document.createElement('li');
            li.className = 'nav-item';
            li.appendChild(a);
            nav.appendChild(li);
        } else {
            a.style.cssText = 'position:fixed;right:14px;bottom:14px;background:#4f7cff;color:#fff;border-radius:30px;padding:10px 16px;z-index:3000;text-decoration:none;box-shadow:0 6px 18px rgba(0,0,0,.4)';
            document.body.appendChild(a);
        }
        paint(a);
    });
})();

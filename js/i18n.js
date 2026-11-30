// English / French switch.
// Content is written twice, in blocks marked lang="en" and lang="fr"; CSS shows the block that
// matches <html lang>. The choice is remembered, and defaults to the browser language.
(function () {
	var root = document.documentElement;
	var saved = null;
	try { saved = localStorage.getItem('lang'); } catch (e) {}
	var lang = saved || ((navigator.language || '').toLowerCase().indexOf('fr') === 0 ? 'fr' : 'en');

	// typed headline: copy the active language's lines into the element Typed.js reads
	function fillTyped() {
		var target = document.getElementById('typed-strings');
		var source = document.getElementById('typed-' + lang);
		if (target && source) { target.innerHTML = source.innerHTML; }
	}

	function apply() {
		root.lang = lang;
		document.querySelectorAll('[data-set-lang]').forEach(function (b) {
			b.setAttribute('aria-pressed', b.getAttribute('data-set-lang') === lang ? 'true' : 'false');
		});
		document.querySelectorAll('[data-label-' + lang + ']').forEach(function (el) {
			el.setAttribute('aria-label', el.getAttribute('data-label-' + lang));
		});
	}

	function set(next) {
		if (next === lang) { return; }
		lang = next;
		try { localStorage.setItem('lang', lang); } catch (e) {}
		apply();
		fillTyped();
		if (window.Typed && document.getElementById('typed')) {
			Typed.new('#typed', {
				stringsElement: document.getElementById('typed-strings'),
				loop: false, typeSpeed: 7, backSpeed: 2, startDelay: 200, backDelay: 1200
			});
		}
		document.dispatchEvent(new CustomEvent('langchange', { detail: lang }));
	}

	// runs before main.js, so Typed.js starts with the right language
	apply();
	fillTyped();
	document.addEventListener('click', function (e) {
		var b = e.target.closest && e.target.closest('[data-set-lang]');
		if (b) { set(b.getAttribute('data-set-lang')); }
	});
})();

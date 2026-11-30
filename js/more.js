function openImg(imgs) {
	var expandImg = document.getElementById("expandedImg");
	var imgText = document.getElementById("imgtext");
	expandImg.src = imgs.src;
	//imgText.innerHTML = imgs.alt;
	expandImg.parentElement.style.display = "block";
}
function openImg2(imgs) {
	var expandImg = document.getElementById("expandedImg2");
	var imgText = document.getElementById("imgtext");
	expandImg.src = imgs.src;
	//imgText.innerHTML = imgs.alt;
	expandImg.parentElement.style.display = "block";
}
function openImg3(imgs) {
	var expandImg = document.getElementById("expandedImg3");
	var imgText = document.getElementById("imgtext");
	expandImg.src = imgs.src;
	//imgText.innerHTML = imgs.alt;
	expandImg.parentElement.style.display = "block";
}

/* In-page views (home / projects / websites / university / resume), driven by the URL hash.
   "#university/bateau" shows a view and scrolls to the anchor named "bateau". */
(function () {
	// the university view is kept in the page but hidden; #university falls back to home
	var names = ['home', 'projects', 'websites', 'resume'];
	var views = {};
	names.forEach(function (n) { views[n] = document.getElementById('view-' + n); });
	if (!views.home) { return; }

	function show() {
		var parts = location.hash.replace('#', '').split('/');
		var name = views[parts[0]] ? parts[0] : 'home';
		names.forEach(function (key) { views[key].hidden = (key !== name); });

		// give the right pane more room when there is more to show
		document.body.classList.toggle('is-wide', name !== 'home');
		document.body.classList.toggle('view-resume', name === 'resume');
		document.body.classList.toggle('view-projects', name === 'projects');

		var target = parts[1] && views[name].querySelector('[name="' + parts[1] + '"]');
		if (target) { target.scrollIntoView(); } else { window.scrollTo(0, 0); }
	}

	window.addEventListener('hashchange', show);
	show();
})();

// Small interactions for the editorial article page.
(function () {
	"use strict";

	// Bookmark toggle
	document.querySelectorAll(".bookmark-btn").forEach(function (btn) {
		btn.addEventListener("click", function () {
			btn.classList.toggle("is-saved");
			var svg = btn.querySelector("svg path");
			if (!svg) return;
			if (btn.classList.contains("is-saved")) {
				svg.setAttribute("fill", "currentColor");
			} else {
				svg.setAttribute("fill", "none");
			}
		});
	});

	// Share button — copies the current URL to clipboard if available.
	document.querySelectorAll(".share-btn").forEach(function (btn) {
		btn.addEventListener("click", function () {
			if (navigator.clipboard && window.location) {
				navigator.clipboard.writeText(window.location.href).then(function () {
					var original = btn.lastChild && btn.lastChild.nodeType === 3 ? btn.lastChild.nodeValue : null;
					btn.lastChild.nodeValue = " Copied";
					setTimeout(function () {
						if (original !== null) btn.lastChild.nodeValue = original;
					}, 1500);
				}).catch(function () { /* ignore */ });
			}
		});
	});

	// Graceful fallback for broken product images
	document.querySelectorAll(".product-image img, .hero-figure img, .look-figure img").forEach(function (img) {
		img.addEventListener("error", function () {
			img.style.display = "none";
			img.parentElement && img.parentElement.classList.add("img-fallback");
		});
	});

	// "Try on this look" pill.
	// Positioning uses CSS position: sticky on the wrapper so the pill scrolls
	// naturally with the body and locks at top: 64px. On mobile only, we
	// adjust the wrapper's margin-top at load so that the pill's initial
	// viewport position is 48px from the bottom of the screen — while
	// preserving the same smooth sticky scroll behavior.
	var pill = document.getElementById("tryOnPill");
	var pillWrapper = document.querySelector(".try-on-sticky");
	var heroEl = document.querySelector(".hero-figure");
	var MOBILE_MAX = 640;
	var BOTTOM_OFFSET = 128;

	function positionPillForMobile() {
		if (!pill || !pillWrapper || !heroEl) return;

		if (window.innerWidth > MOBILE_MAX) {
			// Desktop: let the CSS default (margin-top: -60px) apply.
			pillWrapper.style.marginTop = "";
			return;
		}

		// Measure hero's bottom in absolute document coordinates (stable
		// regardless of current scroll position).
		var heroRect = heroEl.getBoundingClientRect();
		var heroBottomDocY = heroRect.bottom + window.scrollY;

		var viewportH = window.innerHeight;
		var pillH = pill.offsetHeight;

		// We want the wrapper's natural top (in document coords) to be
		// (viewportH − 48 − pillH) so that at scroll = 0 the pill sits
		// 48px above the bottom of the viewport.
		var desiredDocY = viewportH - BOTTOM_OFFSET - pillH;
		var marginTop = desiredDocY - heroBottomDocY;

		pillWrapper.style.marginTop = marginTop + "px";
	}

	// Collapse the pill into a left-edge tab once the user has scrolled
	// noticeably past the hero. The wrapper is already stuck at top: 64px,
	// so this just animates the label + padding + corner radius.
	var COLLAPSE_AFTER_HERO_PX = 160;
	var pillRafId = null;
	function updatePillCollapsed() {
		pillRafId = null;
		if (!pillWrapper || !heroEl) return;
		var heroBottom = heroEl.getBoundingClientRect().bottom;
		// heroBottom is negative once the hero has scrolled above the viewport
		// top; flip the comparison accordingly.
		if (heroBottom < -COLLAPSE_AFTER_HERO_PX) {
			pillWrapper.classList.add("is-collapsed");
		} else {
			pillWrapper.classList.remove("is-collapsed");
		}
	}
	function onPillScroll() {
		if (pillRafId === null) {
			pillRafId = window.requestAnimationFrame(updatePillCollapsed);
		}
	}

	if (pill && pillWrapper && heroEl) {
		// Run now, after layout settles, and after full load (fonts/images
		// can shift the hero height slightly).
		positionPillForMobile();
		window.addEventListener("load", positionPillForMobile);

		// Debounced resize handler — re-position on viewport changes
		// (orientation, window resize, address-bar collapse, etc.).
		var resizeTimer = null;
		window.addEventListener("resize", function () {
			if (resizeTimer) window.clearTimeout(resizeTimer);
			resizeTimer = window.setTimeout(positionPillForMobile, 120);
		});

		// Scroll listener for the collapsed-tab state.
		window.addEventListener("scroll", onPillScroll, { passive: true });
		window.addEventListener("resize", onPillScroll);
		updatePillCollapsed();

		pill.addEventListener("click", function () {
			pill.classList.add("is-pressed");
			setTimeout(function () { pill.classList.remove("is-pressed"); }, 200);
			openLookbook();
		});
	}

	// =========================================================
	// Lookbook overlay: fullscreen product-selection flow that
	// opens when the "Try on this look" pill is tapped.
	//   - Empty state → shows the disabled "SELECT…" hint bar.
	//   - 1+ selected → slides up a white drawer with selected
	//     product thumbnails + a black "TRY ON NOW" CTA.
	// =========================================================
	var overlay = document.getElementById("lookbookOverlay");
	var overlayBack = document.getElementById("lookbookBack");
	var overlayGrid = document.getElementById("lookbookGrid");
	var overlayFooter = document.getElementById("lookbookFooter");
	var overlayHint = document.getElementById("lookbookHint");
	var drawerStrip = document.getElementById("lookbookDrawerStrip");
	var ctaBtn = document.getElementById("lookbookCta");

	// Copy for the bottom hint bar, keyed by current step. The CTA
	// keeps its own (step-2) copy in markup; the hint element is
	// reused for step-1 and step-3 since both render as a plain
	// black/white label bar.
	var HINT_COPY = {
		products: "STEP 1/3: SELECT PRODUCTS",
		journey: "STEP 3/3: CHOOSE YOUR JOURNEY"
	};

	// Preserve selection order so the drawer strip reflects tap order.
	var selectionOrder = [];
	// The drawer strip mirrors the Figma spec: a fixed 5-slot row.
	// Any selections beyond this cap are rejected (user can deselect
	// something first). This keeps every thumbnail small (~80px tall).
	var DRAWER_SLOT_COUNT = 5;

	function openLookbook() {
		if (!overlay) return;
		overlay.classList.add("is-open");
		overlay.setAttribute("aria-hidden", "false");
		document.body.classList.add("lookbook-open");
	}

	function closeLookbook() {
		if (!overlay) return;
		overlay.classList.remove("is-open");
		overlay.setAttribute("aria-hidden", "true");
		document.body.classList.remove("lookbook-open");
		// Reset back to the products step for the next open, so the
		// flow always starts at step 1.
		setStep("products");
	}

	// Fly-up Lookbook promo banner (Figma mobile / desktop). Slides up
	// 10s after each full page load; close or CTA hides it until reload.
	var flyUpBanner = document.getElementById("flyUpLookbookBanner");
	var flyUpClose = document.getElementById("flyUpLookbookClose");
	var flyUpCta = document.getElementById("flyUpLookbookCta");
	var flyUpTimer = null;

	function showFlyUpBanner() {
		if (!flyUpBanner) return;
		flyUpTimer = null;
		flyUpBanner.classList.add("is-visible");
		flyUpBanner.setAttribute("aria-hidden", "false");
		var v = flyUpBanner.querySelector(".fly-up-lookbook-video");
		if (!v) return;
		v.muted = true;
		v.preload = "auto";
		try {
			v.load();
		} catch (err) { /* ignore */ }
		function tryPlay() {
			if (typeof v.play !== "function") return;
			var p = v.play();
			if (p && typeof p.catch === "function") {
				p.catch(function () { /* autoplay policies */ });
			}
		}
		if (v.readyState >= 2) {
			tryPlay();
		} else {
			v.addEventListener("canplay", tryPlay, { once: true });
			tryPlay();
		}
	}

	function hideFlyUpBanner() {
		if (!flyUpBanner) return;
		if (flyUpTimer) {
			window.clearTimeout(flyUpTimer);
			flyUpTimer = null;
		}
		flyUpBanner.classList.remove("is-visible");
		flyUpBanner.setAttribute("aria-hidden", "true");
		var v = flyUpBanner.querySelector(".fly-up-lookbook-video");
		if (v && typeof v.pause === "function") {
			v.pause();
		}
	}

	if (flyUpBanner) {
		flyUpTimer = window.setTimeout(showFlyUpBanner, 10000);

		if (flyUpClose) {
			flyUpClose.addEventListener("click", function () {
				hideFlyUpBanner();
			});
		}
		if (flyUpCta) {
			flyUpCta.addEventListener("click", function () {
				hideFlyUpBanner();
				openLookbook();
			});
		}

		document.addEventListener("keydown", function (e) {
			if (e.key !== "Escape") return;
			if (!flyUpBanner.classList.contains("is-visible")) return;
			hideFlyUpBanner();
		});
	}

	// step ∈ {"products", "journey"}. The products step covers both
	// step-1 (empty) and step-2 (active) footer states — those are
	// driven by the selection count via refreshDrawer().
	function setStep(step) {
		if (!overlay) return;
		overlay.setAttribute("data-step", step);
		if (overlayHint) overlayHint.textContent = HINT_COPY[step] || HINT_COPY.products;
		if (step === "products") {
			refreshDrawer();
		}
		if (step === "journey") {
			// Fresh journey step always starts unselected; the email
			// capture stays hidden until the user picks a card.
			resetJourneySelection();
		}
		// Scroll overlay content back to top when switching frames.
		var inner = overlay.querySelector(".lookbook-inner");
		if (inner) inner.scrollTop = 0;
	}

	function refreshDrawer() {
		if (!overlayFooter || !drawerStrip) return;

		drawerStrip.innerHTML = "";
		for (var i = 0; i < DRAWER_SLOT_COUNT; i++) {
			var slot = document.createElement("div");
			slot.className = "lb-slot";
			var tile = selectionOrder[i];
			if (tile) {
				var src = tile.querySelector("img");
				if (src) {
					var img = document.createElement("img");
					img.src = src.getAttribute("src");
					img.alt = src.getAttribute("alt") || "";
					slot.appendChild(img);
				}
			} else {
				slot.classList.add("is-empty");
			}
			drawerStrip.appendChild(slot);
		}

		overlayFooter.setAttribute(
			"data-state",
			selectionOrder.length > 0 ? "active" : "empty"
		);
	}

	function toggleTile(tile) {
		var pressed = tile.getAttribute("aria-pressed") === "true";
		if (pressed) {
			tile.setAttribute("aria-pressed", "false");
			selectionOrder = selectionOrder.filter(function (t) { return t !== tile; });
		} else {
			if (selectionOrder.length >= DRAWER_SLOT_COUNT) {
				// Selection cap reached — brief shake to give feedback.
				tile.animate(
					[
						{ transform: "translateX(0)" },
						{ transform: "translateX(-4px)" },
						{ transform: "translateX(4px)" },
						{ transform: "translateX(0)" }
					],
					{ duration: 220, easing: "ease-out" }
				);
				return;
			}
			tile.setAttribute("aria-pressed", "true");
			selectionOrder.push(tile);
		}
		refreshDrawer();
	}

	if (overlay && overlayGrid) {
		overlayGrid.addEventListener("click", function (e) {
			var tile = e.target.closest(".lb-tile");
			if (!tile || tile.classList.contains("lb-tile-placeholder")) return;
			toggleTile(tile);
		});

		// Back arrow: in step 3 it walks back to the products grid
		// (preserving selection); otherwise it closes the overlay.
		if (overlayBack) {
			overlayBack.addEventListener("click", function () {
				if (overlay.getAttribute("data-step") === "journey") {
					setStep("products");
				} else {
					closeLookbook();
				}
			});
		}

		// Close on Escape for keyboard accessibility.
		document.addEventListener("keydown", function (e) {
			if (e.key === "Escape" && overlay.classList.contains("is-open")) {
				if (overlay.getAttribute("data-step") === "journey") {
					setStep("products");
				} else {
					closeLookbook();
				}
			}
		});

		// Step-2 CTA → advance to Step 3 (journey cards).
		if (ctaBtn) {
			ctaBtn.addEventListener("click", function () {
				ctaBtn.style.transform = "scale(0.98)";
				setTimeout(function () { ctaBtn.style.transform = ""; }, 160);
				setStep("journey");
			});
		}

		// Journey cards act like radio buttons: picking one marks it as
		// the active choice, dims the other, and reveals the email
		// capture panel below. Tapping the already-selected card keeps
		// it selected (no deselect). Picking the other swaps selection.
		var journeyCardsWrap = overlay.querySelector(".journey-cards");
		var journeyAuth = document.getElementById("journeyAuth");
		var journeyCards = overlay.querySelectorAll(".journey-card");

		function selectJourney(card) {
			journeyCards.forEach(function (c) {
				c.setAttribute("aria-checked", c === card ? "true" : "false");
			});
			if (journeyCardsWrap) journeyCardsWrap.classList.add("has-selection");
			if (journeyAuth) {
				journeyAuth.classList.add("is-visible");
				journeyAuth.setAttribute("aria-hidden", "false");
			}
			overlay.dispatchEvent(new CustomEvent("journey:select", {
				detail: { choice: card.getAttribute("data-journey") }
			}));
		}

		function resetJourneySelection() {
			journeyCards.forEach(function (c) { c.setAttribute("aria-checked", "false"); });
			if (journeyCardsWrap) journeyCardsWrap.classList.remove("has-selection");
			if (journeyAuth) {
				journeyAuth.classList.remove("is-visible");
				journeyAuth.setAttribute("aria-hidden", "true");
			}
			var emailInput = overlay.querySelector(".auth-email");
			if (emailInput) emailInput.value = "";
			var legalCheck = overlay.querySelector(".auth-legal-check");
			if (legalCheck) legalCheck.checked = false;
		}

		// Expose for setStep() closure below — assigned to an outer
		// variable so setStep("journey") can reset the state on entry.
		window.__resetJourneySelection = resetJourneySelection;

		journeyCards.forEach(function (card) {
			card.addEventListener("click", function () {
				card.style.transform = "translateY(0) scale(0.98)";
				setTimeout(function () { card.style.transform = ""; }, 180);
				selectJourney(card);
			});
		});

		// "Continue" → hand off to the avatar onboarding flow. The
		// journey choice + email are surfaced as a CustomEvent for
		// downstream wiring (analytics, routing, etc.).
		var continueBtn = overlay.querySelector(".auth-continue");
		if (continueBtn) {
			continueBtn.addEventListener("click", function () {
				var selected = overlay.querySelector(".journey-card[aria-checked=\"true\"]");
				var email = (overlay.querySelector(".auth-email") || {}).value || "";
				overlay.dispatchEvent(new CustomEvent("journey:continue", {
					detail: {
						choice: selected ? selected.getAttribute("data-journey") : null,
						email: email
					}
				}));
				// Close the lookbook and start the avatar flow. For
				// this prototype both journey choices route to the
				// same avatar onboarding.
				closeLookbook();
				openAvatar();
			});
		}
	}

	// =========================================================
	// Avatar onboarding overlay: 4 full-screen mockup images
	// (assets/onboarding/avatar-onboarding-00{1..4}.jpg) that the
	// user taps through. No functionality wired beyond navigation.
	// =========================================================
	var avatarOverlay = document.getElementById("avatarOverlay");
	var avatarStage = document.getElementById("avatarStage");
	var avatarAdvance = document.getElementById("avatarAdvance");
	var avatarClose = document.getElementById("avatarClose");
	var avatarProgress = document.getElementById("avatarProgress");
	var avatarStepIndex = 0;

	function avatarScreens() {
		return avatarStage ? avatarStage.querySelectorAll(".avatar-screen") : [];
	}
	function avatarDots() {
		return avatarProgress ? avatarProgress.querySelectorAll(".avatar-dot") : [];
	}

	function showAvatarStep(i) {
		var screens = avatarScreens();
		var dots = avatarDots();
		if (!screens.length) return;
		avatarStepIndex = Math.max(0, Math.min(i, screens.length - 1));
		screens.forEach(function (el, idx) {
			el.classList.toggle("is-active", idx === avatarStepIndex);
		});
		dots.forEach(function (el, idx) {
			el.classList.toggle("is-active", idx === avatarStepIndex);
		});
	}

	function openAvatar() {
		if (!avatarOverlay) return;
		avatarStepIndex = 0;
		showAvatarStep(0);
		avatarOverlay.classList.add("is-open");
		avatarOverlay.setAttribute("aria-hidden", "false");
		document.body.classList.add("avatar-open");
	}

	function closeAvatar() {
		if (!avatarOverlay) return;
		avatarOverlay.classList.remove("is-open");
		avatarOverlay.setAttribute("aria-hidden", "true");
		document.body.classList.remove("avatar-open");
	}

	function advanceAvatar() {
		var screens = avatarScreens();
		if (!screens.length) return;
		if (avatarStepIndex >= screens.length - 1) {
			// "Finish" on the last mockup → close this flow and
			// hand off to the loading screen (virtual closet ad).
			closeAvatar();
			openLoading();
			return;
		}
		showAvatarStep(avatarStepIndex + 1);
	}

	if (avatarOverlay) {
		if (avatarAdvance) {
			avatarAdvance.addEventListener("click", advanceAvatar);
		}
		if (avatarClose) {
			avatarClose.addEventListener("click", closeAvatar);
		}
		document.addEventListener("keydown", function (e) {
			if (!avatarOverlay.classList.contains("is-open")) return;
			if (e.key === "Escape") { closeAvatar(); }
			else if (e.key === "ArrowRight" || e.key === " " || e.key === "Enter") {
				e.preventDefault();
				advanceAvatar();
			}
			else if (e.key === "ArrowLeft") {
				showAvatarStep(avatarStepIndex - 1);
			}
		});
	}

	// =========================================================
	// Loading overlay: shows an Instagram-style sponsored story
	// with the ad video while the virtual closet "loads". Closes
	// on the × button or when the video ends.
	// =========================================================
	var loadingOverlay = document.getElementById("loadingOverlay");
	var loadingClose = document.getElementById("loadingClose");
	var loadingVideo = document.getElementById("loadingVideo");

	function openLoading() {
		if (!loadingOverlay) return;
		loadingOverlay.classList.add("is-open");
		loadingOverlay.setAttribute("aria-hidden", "false");
		document.body.classList.add("loading-open");
		if (loadingVideo) {
			try { loadingVideo.currentTime = 0; } catch (err) { /* ignore */ }
			var playPromise = loadingVideo.play();
			if (playPromise && typeof playPromise.catch === "function") {
				playPromise.catch(function () { /* autoplay blocked — ignored */ });
			}
		}
	}

	// closeLoading(handOffToLookbookView):
	//   handOffToLookbookView === true  → hand off to the lookbook
	//        view. If a new look is queued (regen / try-on replay),
	//        apply it to the already-open view; otherwise this is
	//        the first-time flow and we open the view fresh.
	//   handOffToLookbookView === false → just dismiss (user
	//        cancelled). Any queued look is discarded.
	//
	// CRITICAL: this function MUST be a no-op unless the loading
	// overlay is actually on-screen. The <video> element can fire
	// `error` / `ended` etc. at page load (before any user
	// interaction) when the source is still preloading — without
	// this guard those events would leapfrog the user straight to
	// the lookbook view, skipping onboarding entirely.
	function closeLoading(handOffToLookbookView) {
		if (!loadingOverlay) return;
		if (!loadingOverlay.classList.contains("is-open")) return;
		loadingOverlay.classList.remove("is-open");
		loadingOverlay.setAttribute("aria-hidden", "true");
		document.body.classList.remove("loading-open");
		if (loadingVideo) {
			try { loadingVideo.pause(); } catch (err) { /* ignore */ }
		}
		if (handOffToLookbookView === true) {
			if (pendingLookIdx !== null) {
				// Replay flow: lookbook view is already open
				// underneath the loading overlay. Apply the queued
				// look with a pulse and re-baseline the selection
				// so the bottom bar returns to its gray prompt.
				var nextIdx = pendingLookIdx;
				pendingLookIdx = null;
				playLookbookRegen(nextIdx);
				initialSelectionSig = selectionSignature();
				updateRegenBar();
			} else {
				// Initial flow: first time reaching the lookbook.
				openLookbookView();
			}
		} else {
			// User cancelled — drop any queued regen.
			pendingLookIdx = null;
		}
	}

	if (loadingOverlay) {
		// X button dismisses without advancing — matches the
		// "user cancelled the ad" mental model.
		if (loadingClose) loadingClose.addEventListener("click", function () { closeLoading(false); });
		if (loadingVideo) {
			// Let the ad play once, then hand off to the avatar view.
			// The closeLoading guard above makes sure this only takes
			// effect when the loading overlay is actually open.
			loadingVideo.addEventListener("ended", function () { closeLoading(true); });
			// NOTE: intentionally no `error` handler here. The .mov
			// source can fire `error` during page-load preload — that
			// must never advance the flow, or it would open the
			// lookbook view before the user has even interacted.
		}
		document.addEventListener("keydown", function (e) {
			if (!loadingOverlay.classList.contains("is-open")) return;
			if (e.key === "Escape") { closeLoading(false); }
		});
	}

	// =========================================================
	// AI avatar shopping view (.lv-overlay / #lookbookView):
	// opens after the loading ad finishes. The user can toggle
	// between the avatar composite and a product thumbnail grid,
	// bookmark the article, tap the fanned stack, and regenerate
	// the avatar (swaps avatar-001 ↔ avatar-002 with a pulse).
	// =========================================================
	var lvOverlay = document.getElementById("lookbookView");
	var lvBookmark = document.getElementById("lvBookmark");
	var lvRegenerate = document.getElementById("lvRegenerate");
	var lvMenuBtn = document.getElementById("lvMenuBtn");
	var lvMenu = document.getElementById("lvMenu");
	var lvMenuBack = document.getElementById("lvMenuBack");

	// Each "look" ties the avatar render to the three product
	// thumbnails shown in the fanned stack (back → mid → front) so
	// the cart preview stays in sync with whatever outfit the
	// avatar is wearing.
	var looks = [
		{
			avatar: "assets/lookbook-avatar-view/avatar-001.jpg",
			back:  { src: "assets/products/sunglasses.jpg", alt: "", name: "Oval sunglasses" },
			mid:   { src: "assets/products/shoes-002.jpg",  alt: "", name: "Strappy heels" },
			front: { src: "assets/products/dress.jpg",      alt: "Floral midi dress", name: "Floral midi dress" }
		},
		{
			avatar: "assets/lookbook-avatar-view/avatar-002.jpg",
			back:  { src: "assets/products/shoes-001.jpg",  alt: "", name: "Slingback heels" },
			mid:   { src: "assets/products/jeans.jpg",      alt: "", name: "Straight jeans" },
			front: { src: "assets/products/black-tank.jpg", alt: "Black tank top", name: "Black tank top" }
		}
	];
	var avatarIdx = 0;
	// Populated when the user triggers a regen / try-on. The
	// loading overlay replays the ad, and on close applies this
	// queued look to the already-open lookbook view.
	var pendingLookIdx = null;

	function applyLook(idx) {
		if (!lvOverlay) return;
		var look = looks[idx];
		if (!look) return;
		var img = lvOverlay.querySelector(".lv-avatar-img");
		if (img) img.src = look.avatar;
		var slots = [
			[".lv-stack-back",  look.back],
			[".lv-stack-mid",   look.mid],
			[".lv-stack-front", look.front]
		];
		slots.forEach(function (s) {
			var tile = lvOverlay.querySelector(s[0]);
			if (!tile) return;
			var thumb = tile.querySelector("img");
			if (thumb) {
				thumb.src = s[1].src;
				thumb.alt = s[1].alt;
			}
			var name = tile.querySelector(".lv-stack-name");
			if (name) name.textContent = s[1].name;
		});
	}

	// Swap into avatar view, play the brief "regenerating" pulse,
	// and swap in the target look partway through so the new
	// avatar and stack reveal together.
	function playLookbookRegen(nextIdx) {
		if (!lvOverlay) return;
		var canvas = lvOverlay.querySelector(".lv-canvas");
		if (!canvas) return;
		setLookbookViewMode("avatar");
		canvas.classList.add("is-regenerating");
		window.setTimeout(function () {
			avatarIdx = nextIdx;
			applyLook(avatarIdx);
		}, 420);
		window.setTimeout(function () {
			canvas.classList.remove("is-regenerating");
		}, 1200);
	}

	function openLookbookView() {
		if (!lvOverlay) return;
		lvOverlay.classList.add("is-open");
		lvOverlay.setAttribute("aria-hidden", "false");
		document.body.classList.add("lv-open");
		setLookbookViewMode("avatar");
		// Always start with the side menu closed.
		setLookbookMenuOpen(false);
	}

	function closeLookbookView() {
		if (!lvOverlay) return;
		lvOverlay.classList.remove("is-open");
		lvOverlay.setAttribute("aria-hidden", "true");
		document.body.classList.remove("lv-open");
		setLookbookMenuOpen(false);
	}

	// Toggles the side menu open/closed. Also flips the hamburger
	// button into its × state (via aria-expanded → CSS morph).
	function setLookbookMenuOpen(open) {
		if (!lvMenu || !lvMenuBtn) return;
		var frame = lvOverlay && lvOverlay.querySelector(".lv-frame");
		if (open) {
			lvMenu.classList.add("is-open");
			lvMenu.setAttribute("aria-hidden", "false");
			lvMenuBtn.setAttribute("aria-expanded", "true");
			lvMenuBtn.setAttribute("aria-label", "Close menu");
			if (frame) frame.classList.add("menu-open");
		} else {
			lvMenu.classList.remove("is-open");
			lvMenu.setAttribute("aria-hidden", "true");
			lvMenuBtn.setAttribute("aria-expanded", "false");
			lvMenuBtn.setAttribute("aria-label", "Open menu");
			if (frame) frame.classList.remove("menu-open");
		}
	}

	// Snapshot of the initial product selection (taken at page
	// load, and re-baselined whenever the user commits a new look
	// via "TRY ON NOW"). Used to detect whether the current
	// selection differs from the avatar that's currently rendered —
	// which flips the bottom bar into the black "TRY ON NOW" CTA.
	var initialSelectionSig = "";

	function selectionSignature() {
		if (!lvOverlay) return "";
		var ids = [];
		lvOverlay.querySelectorAll(".lv-prod-item.is-selected").forEach(function (item) {
			var id = item.getAttribute("data-product-id");
			if (id) ids.push(id);
		});
		return ids.sort().join("|");
	}

	function isSelectionDirty() {
		return selectionSignature() !== initialSelectionSig;
	}

	// The bottom action bar has three states, driven by the
	// current view and the dirty flag:
	//   avatar                 → black "REGENERATE AVATAR"
	//   products · unchanged   → gray  "SELECT NEW PRODUCTS…"
	//   products · dirty       → black "TRY ON NOW"
	function updateRegenBar() {
		if (!lvRegenerate || !lvOverlay) return;
		var canvas = lvOverlay.querySelector(".lv-canvas");
		var view = canvas ? canvas.getAttribute("data-view") : "avatar";
		if (view === "products") {
			if (isSelectionDirty()) {
				lvRegenerate.textContent = "TRY ON NOW";
				lvRegenerate.classList.remove("is-products");
				lvRegenerate.classList.add("is-tryon");
				lvRegenerate.removeAttribute("aria-disabled");
			} else {
				lvRegenerate.textContent = "SELECT NEW PRODUCTS TO CREATE NEW LOOK";
				lvRegenerate.classList.add("is-products");
				lvRegenerate.classList.remove("is-tryon");
				// Gray bar is a prompt, not a real CTA — mark it so
				// AT tech can convey that state.
				lvRegenerate.setAttribute("aria-disabled", "true");
			}
		} else {
			lvRegenerate.textContent = "REGENERATE AVATAR";
			lvRegenerate.classList.remove("is-products");
			lvRegenerate.classList.remove("is-tryon");
			lvRegenerate.removeAttribute("aria-disabled");
		}
	}

	function setLookbookViewMode(view) {
		if (!lvOverlay) return;
		var canvas = lvOverlay.querySelector(".lv-canvas");
		if (canvas) canvas.setAttribute("data-view", view);
		var btns = lvOverlay.querySelectorAll(".lv-toggle-btn");
		btns.forEach(function (b) {
			var isActive = b.getAttribute("data-view") === view;
			b.classList.toggle("is-active", isActive);
			b.setAttribute("aria-selected", isActive ? "true" : "false");
		});

		// Always collapse the product stack on a view change —
		// keeps the default state clean whenever the user hops
		// between avatar / products or triggers a regen.
		var stack = lvOverlay.querySelector(".lv-stack");
		if (stack) {
			stack.classList.remove("is-expanded");
			stack.setAttribute("aria-expanded", "false");
			stack.setAttribute("aria-label", "View selected products");
		}

		// Save button text swaps with the view.
		//   avatar   → "Save this look"
		//   products → "Save products to lookbook"
		var saveBtn = lvOverlay.querySelector(".lv-save");
		if (saveBtn) {
			var saveText = view === "products"
				? "Save products to lookbook"
				: "Save this look";
			var saveLabel = saveBtn.querySelector("span");
			if (saveLabel) saveLabel.textContent = saveText;
			saveBtn.setAttribute("aria-label", saveText);
		}

		// Re-evaluate the bottom bar — its copy depends on both the
		// current view AND whether the selection is dirty.
		updateRegenBar();
	}

	if (lvOverlay) {
		// Hamburger ↔ × toggle for the side menu.
		if (lvMenuBtn) {
			lvMenuBtn.addEventListener("click", function () {
				var isOpen = lvMenuBtn.getAttribute("aria-expanded") === "true";
				setLookbookMenuOpen(!isOpen);
			});
		}

		// "Back to ELLE.com" — dismiss the whole lookbook view and
		// return the user to the underlying article.
		if (lvMenuBack) {
			lvMenuBack.addEventListener("click", function () {
				closeLookbookView();
				// Scroll the article into view in case the user has
				// drifted; behaviour: smooth so the transition feels
				// intentional.
				try { window.scrollTo({ top: 0, behavior: "smooth" }); } catch (err) { window.scrollTo(0, 0); }
			});
		}

		// Toggle: avatar ↔ products.
		lvOverlay.querySelectorAll(".lv-toggle-btn").forEach(function (btn) {
			btn.addEventListener("click", function () {
				setLookbookViewMode(btn.getAttribute("data-view"));
			});
		});

		// Tapping the fanned stack toggles its two visual states:
		// collapsed fan (Figma 558-3480) ↔ expanded vertical
		// column of labelled thumbnails (Figma 558-3553).
		var lvStack = lvOverlay.querySelector(".lv-stack");
		if (lvStack) {
			lvStack.addEventListener("click", function () {
				var expanded = lvStack.getAttribute("aria-expanded") === "true";
				lvStack.classList.toggle("is-expanded", !expanded);
				lvStack.setAttribute("aria-expanded", expanded ? "false" : "true");
				lvStack.setAttribute(
					"aria-label",
					expanded ? "View selected products" : "Hide selected products"
				);
			});
		}

		// Product-row selection. Behaviour is driven by the row's
		// data-select-mode attribute:
		//   single  →  picking a new tile auto-deselects the
		//              previously selected tile in that row (radio-
		//              style). Tapping the already-selected tile
		//              is a no-op — "must select" rows always have
		//              something chosen.
		//   multi   →  each tap toggles the tile independently,
		//              up to data-max selections per row (shake
		//              feedback when the cap is reached).
		lvOverlay.querySelectorAll(".lv-prod-row").forEach(function (row) {
			var mode = row.getAttribute("data-select-mode") || "single";
			var max = parseInt(row.getAttribute("data-max") || "0", 10);

			function selectOnly(item) {
				row.querySelectorAll(".lv-prod-item.is-selected").forEach(function (s) {
					if (s !== item) {
						s.classList.remove("is-selected");
						s.setAttribute("aria-pressed", "false");
					}
				});
				item.classList.add("is-selected");
				item.setAttribute("aria-pressed", "true");
			}

			function toggle(item) {
				var selected = item.classList.contains("is-selected");
				if (!selected && max > 0) {
					var picked = row.querySelectorAll(".lv-prod-item.is-selected").length;
					if (picked >= max) {
						item.animate(
							[
								{ transform: "translateX(0)" },
								{ transform: "translateX(-3px)" },
								{ transform: "translateX(3px)" },
								{ transform: "translateX(0)" }
							],
							{ duration: 200, easing: "ease-out" }
						);
						return false;
					}
				}
				item.classList.toggle("is-selected");
				item.setAttribute("aria-pressed", selected ? "false" : "true");
				return true;
			}

			row.querySelectorAll(".lv-prod-item").forEach(function (item) {
				item.addEventListener("click", function () {
					var changed = false;
					if (mode === "multi") {
						changed = toggle(item);
					} else {
						// Single-select: ignore taps on the already-
						// selected tile to preserve the "must select"
						// invariant for Tops / Shoes rows.
						if (item.classList.contains("is-selected")) return;
						selectOnly(item);
						changed = true;
					}
					if (changed) updateRegenBar();
				});
			});
		});

		// Capture the baseline selection so we can detect when the
		// user has picked something different from the avatar that's
		// currently rendered.
		initialSelectionSig = selectionSignature();

		// Bookmark ("Save this article") is a stateful toggle.
		if (lvBookmark) {
			lvBookmark.addEventListener("click", function () {
				var pressed = lvBookmark.getAttribute("aria-pressed") === "true";
				lvBookmark.setAttribute("aria-pressed", pressed ? "false" : "true");
			});
		}

		// Bottom action bar. Behaviour depends on the current state:
		//   avatar               → "REGENERATE AVATAR" → swap avatar
		//                          image with a pulse.
		//   products · dirty     → "TRY ON NOW"        → hop back to
		//                          avatar view, play the pulse, and
		//                          re-baseline the selection so the
		//                          next visit to products starts
		//                          "clean" again.
		//   products · unchanged → gray prompt, no-op.
		if (lvRegenerate) {
			lvRegenerate.addEventListener("click", function () {
				var canvas = lvOverlay.querySelector(".lv-canvas");
				var view = canvas ? canvas.getAttribute("data-view") : "avatar";
				if (view === "products" && !isSelectionDirty()) {
					// Gray prompt state — nothing to do yet.
					return;
				}
				// Either "REGENERATE AVATAR" (avatar view) or
				// "TRY ON NOW" (products view · dirty). Both replay
				// the loading ad before revealing the new look:
				// queue the next look, then re-open the loading
				// overlay. closeLoading() applies the queued look
				// when the video finishes.
				pendingLookIdx = (avatarIdx + 1) % looks.length;
				openLoading();
			});
		}

		// Esc: close the side menu first if it's open, otherwise
		// dismiss the whole view (prototype convenience).
		document.addEventListener("keydown", function (e) {
			if (!lvOverlay.classList.contains("is-open")) return;
			if (e.key !== "Escape") return;
			if (lvMenu && lvMenu.classList.contains("is-open")) {
				setLookbookMenuOpen(false);
			} else {
				closeLookbookView();
			}
		});
	}

	// Hoisted reset so setStep() (defined earlier in the IIFE) can
	// call it without a forward reference. Falls back to a no-op
	// when the overlay isn't in the DOM.
	function resetJourneySelection() {
		if (typeof window.__resetJourneySelection === "function") {
			window.__resetJourneySelection();
		}
	}
})();

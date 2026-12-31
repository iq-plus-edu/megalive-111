/** Mega Live 11.01 trên trình duyệt: đếm ngược, sao chép mã, hộp thoại, vuốt ngang trên điện thoại. */
import type { Course } from "../../megalive/view";

const SLIDE_MS = 520;
const AUTOPLAY_MS = 3500;

// Không dùng thẳng `ParentNode`: kiểu `Element` của Cloudflare Workers đè lên `append` của trình duyệt.
type Scope = Pick<ParentNode, 'querySelector' | 'querySelectorAll'>;
const $ = <T extends HTMLElement>(selector: string, scope: Scope = document) => scope.querySelector<T>(selector);
const $$ = (selector: string, scope: Scope = document) => Array.from(scope.querySelectorAll<HTMLElement>(selector));
const pad = (number: number) => String(number).padStart(2, '0');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const phone = matchMedia('(max-width: 680px)');

const courses: Course[] = JSON.parse($('#courses-data')!.textContent!);

/* ---------- Đếm ngược ---------- */

const start = Number(document.body.dataset.start);
const end = Number(document.body.dataset.end);

function tick() {
	const now = Date.now();
	const left = Math.max(0, Math.floor((start - now) / 1000));
	const parts = {
		days: Math.floor(left / 86400),
		hours: Math.floor(left / 3600) % 24,
		minutes: Math.floor(left / 60) % 60,
		seconds: left % 60,
	};
	for (const [name, value] of Object.entries(parts)) $(`[data-clock="${name}"]`)!.textContent = pad(value);
	$('[data-countdown-label]')!.textContent = left > 0 ? 'Bắt đầu sau' : now < end ? 'Đang diễn ra' : 'Đã kết thúc';
}
tick();
setInterval(tick, 1000);

/* ---------- Sao chép mã voucher ---------- */

async function copyText(text: string): Promise<boolean> {
	try {
		await navigator.clipboard.writeText(text);
		return true;
	} catch {
		const area = document.createElement('textarea');
		area.value = text;
		document.body.appendChild(area);
		area.select();
		const done = document.execCommand('copy');
		area.remove();
		return done;
	}
}

$$('[data-copy]').forEach((button) => {
	const label = $('[data-copy-label]', button)!;
	let timer: number | undefined;
	button.addEventListener('click', async () => {
		label.textContent = (await copyText(button.dataset.copy!)) ? 'Đã sao chép' : 'Chưa chép được';
		clearTimeout(timer);
		timer = window.setTimeout(() => { label.textContent = 'Sao chép mã'; }, 2000);
	});
});

/* ---------- Hộp thoại "Xem thêm" ---------- */

const modal = $('#course-modal')!;
let opener: HTMLElement | null = null;

const behind = () => $$(':scope > :not(.modal)', $('.page')!);

function closeModal() {
	modal.removeAttribute('data-open');
	behind().forEach((item) => { item.inert = false; });
	opener?.focus({ preventScroll: true });
	opener = null;
}

function fillList(name: 'outcomes' | 'targets', rows: string[]) {
	const list = $(`[data-list="${name}"]`, modal)!;
	const template = $<HTMLTemplateElement & HTMLElement>('template', list)!;
	$$(':scope > li', list).forEach((item) => item.remove());
	rows.forEach((text) => {
		const row = template.content.firstElementChild!.cloneNode(true) as HTMLElement;
		(row.querySelector('span') ?? row).textContent = text;
		list.appendChild(row);
	});
	list.hidden = $(`[data-title="${name}"]`, modal)!.hidden = !rows.length;
}

function openDetail(course: Course) {
	const values: Record<string, string> = {
		time: course.time,
		image: course.image,
		avatar: course.avatar,
		host: course.host,
		name: course.name,
		price: course.price,
	};
	$$('[data-field]', modal).forEach((item) => {
		const value = values[item.dataset.field!] ?? '';
		if (item instanceof HTMLImageElement) {
			if (value) item.src = value;
			else item.removeAttribute('src');
		} else item.textContent = value;
		item.hidden = !value;
	});
	$<HTMLImageElement>('[data-field="image"]', modal)!.alt = `Ảnh khóa học ${course.name}`;
	fillList('outcomes', course.outcomes);
	fillList('targets', course.targets);

	const slots = $('[data-slots]', modal)!;
	slots.hidden = !course.seats;
	if (course.seats) {
		$('[data-slots-left]', slots)!.textContent = course.seats.label;
		const bar = $<HTMLProgressElement>('[data-slots-taken]', slots)!;
		bar.max = course.seats.limit;
		bar.value = course.seats.taken;
	}

	const cta = $<HTMLAnchorElement>('[data-cta]', modal)!;
	cta.textContent = course.cta.label;
	cta.href = course.cta.href;
	cta.classList.toggle('is-booked', course.cta.plain);
	cta.toggleAttribute('data-claim', course.cta.claim);

	$('[role="dialog"]', modal)!.setAttribute('aria-label', course.name);
	modal.setAttribute('data-open', '');
	behind().forEach((item) => { item.inert = true; });
	cta.focus({ preventScroll: true });
	$('.dialog-content', modal)!.scrollTop = 0;
}

document.addEventListener('keydown', (event) => {
	if (event.key === 'Escape' && modal.hasAttribute('data-open')) closeModal();
});

document.addEventListener('click', (event) => {
	const target = event.target as Element;
	if (target.closest('[data-close]') || target === modal) { closeModal(); return; }
	const more = target.closest<HTMLElement>('[data-open-detail]');
	if (!more) return;
	opener = more;
	openDetail(courses[Number(more.closest<HTMLElement>('[data-course]')!.dataset.course)]!);
});

/* ---------- Vuốt ngang trên điện thoại ----------
	 Thẻ ở giữa rõ nét, hai thẻ bên mờ và nhỏ lại, chạy vòng tròn, tự chuyển sau 3,5 giây.
	 Từ 681px trở lên thẻ xếp lưới và phần này tự tắt. */

function carousel(track: HTMLElement) {
	const box = track.parentElement!;
	const originals = $$(':scope > [data-course]', track);
	const count = originals.length;

	// Mỗi đầu thêm 2 bản sao (hàng chỉ có 1 khóa thì 1) để chạy vòng tròn; bản sao chỉ hiện trên điện thoại
	const extra = Math.min(2, count);
	const copy = (card: HTMLElement) => {
		const clone = card.cloneNode(true) as HTMLElement;
		clone.classList.add('md:hidden');
		clone.inert = true;
		clone.setAttribute('aria-hidden', 'true');
		return clone;
	};
	originals.slice(-extra).map(copy).forEach((clone) => track.insertBefore(clone, originals[0]!));
	originals.slice(0, extra).map(copy).forEach((clone) => track.appendChild(clone));
	const cards = $$(':scope > [data-course]', track);

	let frame = 0, flight = 0, settleTimer = 0, width = 0;
	let touching = false, drag: { x: number; left: number; index: number } | null = null, moved = false, target = -1;
	let hovering = false, visible = false, lastMove = Date.now();

	const step = () => cards[1]!.offsetLeft - cards[0]!.offsetLeft;
	const offsetOf = (i: number) => cards[i]!.offsetLeft + cards[i]!.offsetWidth / 2 - track.clientWidth / 2;
	const clamp = (i: number) => Math.max(0, Math.min(cards.length - 1, i));
	const nearest = () => clamp(Math.round((track.scrollLeft - offsetOf(0)) / step()));

	function paint() {
		frame = 0;
		const middle = track.scrollLeft + track.clientWidth / 2;
		const gap = phone.matches ? step() : 1;
		cards.forEach((card) => {
			if (!phone.matches) {
				card.style.scale = card.style.filter = '';
				delete card.dataset.active;
				return;
			}
			const center = card.offsetLeft + card.offsetWidth / 2;
			const distance = Math.min(1, Math.abs(center - middle) / gap);
			const away = distance < 0.02 ? 0 : distance;
			card.style.scale = (1 - 0.13 * away).toFixed(3);
			card.style.filter = away ? `blur(${(3.2 * away).toFixed(2)}px) brightness(${(1 - 0.42 * away).toFixed(2)})` : '';
			card.dataset.active = distance < 0.5 ? '1' : '0';
		});
	}
	const requestPaint = () => { if (!frame) frame = requestAnimationFrame(paint); };

	const stop = () => { cancelAnimationFrame(flight); flight = 0; };
	const settleLater = () => { clearTimeout(settleTimer); settleTimer = window.setTimeout(settle, 130); };

	// Dừng ở bản sao thì nhảy ngầm về thẻ thật tương ứng
	function settle() {
		if (touching || drag || flight || !phone.matches) return;
		const i = nearest();
		if (Math.abs(track.scrollLeft - offsetOf(i)) > 2) return;
		if (i < extra) track.scrollLeft = offsetOf(i + count);
		else if (i >= count + extra) track.scrollLeft = offsetOf(i - count);
		track.style.scrollSnapType = '';
		target = -1;
		paint();
	}

	function slideTo(i: number) {
		stop();
		const from = track.scrollLeft;
		const to = offsetOf(i);
		if (reduced.matches) { track.scrollLeft = to; requestPaint(); return; }
		const start = performance.now();
		track.style.scrollSnapType = 'none';
		const run = (now: number) => {
			const t = Math.min(1, Math.max(0, (now - start) / SLIDE_MS));
			const eased = t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2;
			track.scrollLeft = from + (to - from) * eased;
			paint();
			if (t < 1) flight = requestAnimationFrame(run);
			else { flight = 0; settleLater(); }
		};
		flight = requestAnimationFrame(run);
	}

	function slideBy(delta: number) {
		target = clamp((target < 0 ? nearest() : target) + delta);
		slideTo(target);
		settleLater();
	}

	track.addEventListener('scroll', () => { requestPaint(); settleLater(); }, { passive: true });
	track.addEventListener('scrollend', settle);

	// Ngón tay
	track.addEventListener('touchstart', () => {
		touching = true; stop(); target = -1; lastMove = Date.now();
		track.style.scrollSnapType = '';
	}, { passive: true });
	['touchend', 'touchcancel'].forEach((name) => track.addEventListener(name, () => {
		touching = false; lastMove = Date.now(); settleLater();
	}, { passive: true }));

	// Kéo bằng chuột khi cửa sổ hẹp
	track.addEventListener('pointerdown', (event) => {
		moved = false;
		if (event.pointerType !== 'mouse' || event.button || !phone.matches) return;
		stop(); target = -1; lastMove = Date.now();
		drag = { x: event.clientX, left: track.scrollLeft, index: nearest() };
	});
	window.addEventListener('pointermove', (event) => {
		if (!drag) return;
		const delta = event.clientX - drag.x;
		if (!moved && Math.abs(delta) < 6) return;
		moved = true;
		track.style.scrollSnapType = 'none';
		track.scrollLeft = drag.left - delta;
	});
	window.addEventListener('pointerup', (event) => {
		if (!drag) return;
		const delta = event.clientX - drag.x;
		const next = drag.index + (moved && Math.abs(delta) > 36 ? (delta < 0 ? 1 : -1) : 0);
		drag = null;
		if (moved) { slideTo(clamp(next)); settleLater(); }
	});
	track.addEventListener('dragstart', (event) => event.preventDefault());

	// Vừa kéo xong thì không tính là bấm; bấm vào thẻ bên cạnh thì đưa thẻ đó vào giữa
	track.addEventListener('click', (event) => {
		if (!phone.matches) return;
		if (moved) { moved = false; event.preventDefault(); event.stopPropagation(); return; }
		const x = event.clientX - track.getBoundingClientRect().left - track.clientWidth / 2;
		if (event.detail && Math.abs(x) > cards[0]!.offsetWidth / 2) {
			event.preventDefault(); event.stopPropagation();
			slideTo(clamp(nearest() + Math.sign(x)));
		}
	}, true);

	// Nút mũi tên
	$('[data-prev]', box)!.addEventListener('click', () => { lastMove = Date.now() + 2000; slideBy(-1); });
	$('[data-next]', box)!.addEventListener('click', () => { lastMove = Date.now() + 2000; slideBy(1); });

	// Tự chạy, tạm dừng khi đang chạm, rê chuột, mở hộp thoại hoặc khuất màn hình
	box.addEventListener('pointerenter', (event) => { hovering = event.pointerType === 'mouse'; });
	box.addEventListener('pointerleave', () => { hovering = false; lastMove = Date.now() - 1500; });
	new IntersectionObserver((entries) => { visible = entries.at(-1)!.isIntersecting; }, { threshold: 0.35 }).observe(track);
	setInterval(() => {
		const paused = touching || drag || hovering || document.hidden || !visible
			|| $(':focus-visible', box) || $('.modal[data-open]');
		if (paused) lastMove = Math.max(lastMove, Date.now() - 1500);
		else if (phone.matches && !reduced.matches && Date.now() - lastMove > AUTOPLAY_MS) {
			lastMove = Date.now();
			slideBy(1);
		}
	}, 250);

	new ResizeObserver(() => {
		if (track.clientWidth === width) return;
		const i = width && phone.matches ? nearest() : extra;
		width = track.clientWidth;
		if (phone.matches) track.scrollLeft = offsetOf(Math.max(extra, i));
		paint();
	}).observe(track);
}

$$('[data-carousel]').forEach(carousel);

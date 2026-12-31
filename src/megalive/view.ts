/** Từ khóa học của IQ+ thành những gì trang hiện ra. Quy tắc giống Mega Live 12.12. */
import type { IqEvent } from "./api";

const WEEKDAYS: Record<string, string> = {
	Mon: "Thứ Hai", Tue: "Thứ Ba", Wed: "Thứ Tư", Thu: "Thứ Năm", Fri: "Thứ Sáu", Sat: "Thứ Bảy", Sun: "Chủ Nhật",
};
const VN = new Intl.DateTimeFormat("en-GB", {
	timeZone: "Asia/Ho_Chi_Minh",
	weekday: "short", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
});
const vn = (ms: number) => Object.fromEntries(VN.formatToParts(ms).map((p) => [p.type, p.value])) as Record<string, string>;
const time = (ms: number) => {
	const p = vn(ms);
	return `${p.hour}:${p.minute}`;
};
const range = (a: number, b: number) => [a, b].filter(Boolean).map(time).join(" - ");
const date = (ms: number) => {
	const p = vn(ms);
	return `${p.day}/${p.month}/${p.year}`;
};
/** 1290000 → "1.290.000đ" */
const vnd = (n: number) => `${String(Math.round(n)).replace(/\B(?=(\d{3})+$)/g, ".")}đ`;

const clean = (v?: string | null) => v?.trim() || "";
const lines = (v: string[] | null) => (v ?? []).map(clean).filter(Boolean);

/** Cá nhân thì hiện tên và ảnh của người đó, tổ chức thì của tổ chức (`corpPerson` bên iq-plus-nuxt). */
function hostOf(c: IqEvent["owner"]) {
	const o = c?.type === "INDIVIDUAL" ? c.owner : null;
	return {
		name: [clean(o?.first_name), clean(o?.last_name)].filter(Boolean).join(" ") || clean(o?.username) || clean(c?.company_name) || clean(c?.legal_name),
		avatar: clean(o?.avatar) || clean(c?.avatar) || clean(c?.logo),
	};
}

/** "Sắp hết" khi còn 10 suất trở xuống, hoặc còn nửa số suất với lớp dưới 20 chỗ. */
const LOW_SEATS = 10;
function seatsOf(ev: IqEvent) {
	const t = ev.cheapest_ticket?.ticket;
	// Vé không giới hạn thì không có gì để đếm.
	if (!t?.limit || t.quantity == null) return null;
	const left = Math.min(t.limit, Math.max(0, t.quantity));
	const low = left <= Math.min(LOW_SEATS, t.limit / 2);
	return {
		limit: t.limit,
		taken: t.limit - left,
		out: !left,
		label: !left ? "Đã hết suất" : low ? `Sắp hết, còn ${left} suất` : `Còn ${left} suất giá ưu đãi`,
	};
}

export interface Links {
	/** Tên đợt trên URL (`mega-live-11-1`), để trang giữ chỗ biết đường quay về. */
	page: string;
	/** Đang ở trong webview của app: giữ `?mobile=true` trên mọi link về IQ+. */
	mobile: boolean;
}

/** Trang chạy qua proxy của IQ+ nên link về IQ+ là link gốc, theo tên miền đang mở. */
export function iqLink({ mobile }: Links, path: string, query: Record<string, string> = {}): string {
	const q = new URLSearchParams({ ...query, ...(mobile ? { mobile: "true" } : {}) }).toString();
	return `${path}${q ? `?${q}` : ""}`;
}

function courseOf(ev: IqEvent, voucher: string, links: Links) {
	const host = hostOf(ev.owner);
	const seats = seatsOf(ev);
	const ticket = ev.cheapest_ticket?.ticket;
	const price = Number(ticket?.price) || 0;
	const outcomes = lines(ev.outcomes);
	const targets = lines(ev.targets);
	const page = iqLink(links, `/vi/course/${encodeURIComponent(ev.slug)}`);
	// Trang /mega-live/claim của iq-plus-nuxt lo đăng nhập, giỏ hàng và checkout 0đ.
	const claim = iqLink(links, "/mega-live/claim", { from: links.page, event: String(ev.id), voucher });
	const cta = ticket?.has_bought
		? { label: "Đã giữ chỗ", href: page, plain: true, claim: false }
		: seats?.out
			? { label: "Hết suất", href: page, plain: true, claim: false }
			: ticket?.id && voucher
				? { label: "Giữ chỗ ngay", href: claim, plain: false, claim: true }
				: { label: "Xem khóa học", href: page, plain: false, claim: false };
	return {
		name: ev.name,
		image: ev.images?.[0] || "",
		time: ev.begin_at ? range(ev.begin_at, ev.end_at ?? 0) : "",
		host: host.name,
		avatar: host.avatar,
		initial: host.name.split(" ").pop()?.charAt(0).toUpperCase() || "",
		price: price > 0 ? vnd(price) : "",
		outcomes,
		targets,
		seats,
		cta,
	};
}
export type Course = ReturnType<typeof courseOf>;

export function megaLive({ start, end, voucher, events, links }: { start: number; end: number; voucher: string; events: IqEvent[]; links: Links }) {
	const p = vn(start);
	return {
		voucher,
		start,
		end,
		day: `${p.day}.${p.month}`,
		dateLabel: `${WEEKDAYS[p.weekday!]}, ${date(start)}`,
		hours: range(start, end),
		courses: events.map((e) => courseOf(e, voucher, links)),
	};
}

/** Như design: hai hàng 4 khóa, còn lại nằm chung hàng cuối. */
export const groupsOf = <T,>(rows: T[]): T[][] => [rows.slice(0, 4), rows.slice(4, 8), rows.slice(8)].filter((g) => g.length);

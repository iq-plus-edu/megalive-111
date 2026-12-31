/** Phần máy chủ dùng chung cho trang của mọi đợt Mega Live. */
import type { AstroGlobal } from "astro";
import { getEmDashEntry } from "emdash";
import { eventIds, getEvents, iqApi, type IqEvent } from "./api";
import { megaLive } from "./view";

export interface Schedule {
	/** Tên đợt trên URL, cũng là slug của mục "Mega Live" trong trang quản trị EmDash. */
	page: string;
	/** Giờ của cả sự kiện, dạng 2027-01-11T10:00:00+07:00. */
	start: string;
	end: string;
}

/**
 * Dữ liệu cho giao diện. `null`: chưa đăng mục này, hoặc nó chưa có khóa nào cho môi trường
 * đang mở; khi đó trang trả 404.
 */
export async function loadMegaLive({ request, url, response }: AstroGlobal, { page, start, end }: Schedule) {
	// Có nút "Đã giữ chỗ" của từng người.
	response.headers.set("cache-control", "private, no-store");

	const api = iqApi(request.headers);
	const { entry, error: cmsError } = await getEmDashEntry("mega_lives", page);
	const ids = eventIds(entry?.data[`events_${api.env}`]);
	if (!cmsError && !ids.length) return null;

	let events: IqEvent[] = [];
	let failed = false;
	try {
		if (cmsError) throw cmsError;
		events = await getEvents(api, ids);
	} catch (error) {
		console.error(`[${page}]`, error);
		failed = true;
		response.status = 503;
	}

	// Proxy của IQ+ gửi tên miền người xem đang mở, để ảnh chia sẻ nằm trên tên miền đó.
	const forwarded = request.headers.get("x-forwarded-origin") ?? "";
	const links = { page, mobile: url.searchParams.get("mobile") === "true" };
	return {
		...megaLive({ start: Date.parse(start), end: Date.parse(end), voucher: entry?.data.voucher_code?.trim() ?? "", events, links }),
		links,
		failed,
		origin: /^https?:\/\/[a-z0-9.:-]+$/i.test(forwarded) ? forwarded : url.origin,
		canonical: `https://iqplus.education/${page}`,
	};
}
export type MegaLive = NonNullable<Awaited<ReturnType<typeof loadMegaLive>>>;

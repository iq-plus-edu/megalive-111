/**
 * Các khóa của Mega Live, lấy từ API commerce của IQ+. EmDash chỉ lưu id khóa và mã voucher;
 * tên, giờ học, giá và số suất luôn đọc từ IQ+.
 */

const STAGING = "https://commerce-staging.iqplus.education";
const PRODUCTION = "https://commerce.iqplus.education";
const DEFAULT = import.meta.env.DEV ? STAGING : PRODUCTION;
const TIMEOUT_MS = 8000;

export interface IqApi {
	env: "staging" | "production";
	commerce: string;
	/** Token IQ+ của người xem, để biết khóa nào đã giữ chỗ. Khách thì không có. */
	token: string | null;
}

/**
 * IQ+ (staging hay production) gửi kèm địa chỉ API của chính nó, nên một bản deploy dùng được
 * cho cả hai. Chỉ nhận tên miền IQ+: token của người xem được gửi tới đó.
 */
export function iqApi(headers: Headers): IqApi {
	const sent = headers.get("x-iq-commerce-api") ?? "";
	const commerce = /^https:\/\/[a-z0-9-]+\.iqplus\.education$/.test(sent) ? sent : DEFAULT;
	return { env: commerce === PRODUCTION ? "production" : "staging", commerce, token: headers.get("x-iq-token") };
}

interface Owner {
	type?: string | null;
	company_name?: string | null;
	legal_name?: string | null;
	avatar?: string | null;
	logo?: string | null;
	owner?: { first_name?: string | null; last_name?: string | null; username?: string | null; avatar?: string | null } | null;
}

export interface IqEvent {
	id: number;
	name: string;
	slug: string;
	begin_at: number | null;
	end_at: number | null;
	images: string[] | null;
	outcomes: string[] | null;
	targets: string[] | null;
	owner: Owner | null;
	cheapest_ticket: {
		ticket: { id: string; price: string | number | null; has_bought: boolean | null; limit: number | null; quantity: number | null } | null;
	} | null;
}

interface GqlError {
	message?: string;
	status?: number;
}

async function gql<T>(base: string, query: string, variables: object, token?: string | null): Promise<{ data?: T | null; errors?: GqlError[] }> {
	const res = await fetch(`${base}/graphql/v1`, {
		method: "POST",
		headers: { "content-type": "application/json", ...(token ? { authorization: token } : {}) },
		body: JSON.stringify({ query, variables }),
		signal: AbortSignal.timeout(TIMEOUT_MS),
	});
	if (!res.ok) throw new Error(`HTTP ${res.status}`);
	return res.json();
}

/** "336, 337" hoặc mỗi dòng một id → [336, 337] */
export const eventIds = (text?: string | null) => [...new Set((text ?? "").match(/\d+/g)?.map(Number))].filter((n) => Number.isSafeInteger(n) && n > 0);

const EVENT_FIELDS = `id name slug begin_at end_at images outcomes targets owner
	cheapest_ticket { ticket { id price has_bought limit quantity } }`;

/** Các khóa theo đúng thứ tự của `ids`. Khóa không tải được thì bỏ qua. */
export async function getEvents(api: IqApi, ids: number[]): Promise<IqEvent[]> {
	// `eventIds` chỉ trả số nguyên dương nên ghép thẳng vào câu truy vấn được.
	const query = `query { ${ids.map((id, i) => `e${i}: event(id: ${id}) { ${EVENT_FIELDS} }`).join("\n")} }`;
	const load = async (token: string | null) => {
		const { data, errors } = await gql<Record<string, IqEvent | null>>(api.commerce, query, {}, token);
		const events = ids.flatMap((_, i) => data?.[`e${i}`] ?? []);
		if (!events.length) throw new Error(`events: ${JSON.stringify(errors)}`);
		return events;
	};
	if (!api.token) return load(null);
	// Token hỏng thì vẫn phải xem được trang, như khách.
	return load(api.token).catch(() => load(null));
}

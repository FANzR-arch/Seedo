use super::api_v1::{error, ApiContext, ApiRequest, ApiResponse};

pub fn constant_time_eq(a: &[u8], b: &[u8]) -> bool {
    let mut difference = a.len() ^ b.len();
    for i in 0..a.len().max(b.len()) {
        difference |= (a.get(i).copied().unwrap_or(0) ^ b.get(i).copied().unwrap_or(0)) as usize;
    }
    difference == 0
}

pub fn check(req: &ApiRequest, ctx: &ApiContext) -> Result<(), ApiResponse> {
    if req.headers.contains_key("origin")
        || !matches!(
            req.headers.get("host").map(String::as_str),
            Some("127.0.0.1:16123" | "localhost:16123")
        )
    {
        return Err(error(403, "forbidden", "仅允许本机非浏览器客户端访问"));
    }
    let now = (ctx.now)();
    let mut failures = ctx.failures.lock().unwrap_or_else(|e| e.into_inner());
    if failures.1 > now {
        return Err(error(429, "too_many_requests", "认证失败过多，请稍后重试"));
    }
    if failures.1 != 0 {
        *failures = (0, 0);
    }
    let token = ctx.api.token();
    let supplied = req
        .headers
        .get("authorization")
        .and_then(|h| h.strip_prefix("Bearer "))
        .unwrap_or("");
    if !constant_time_eq(
        token.as_deref().unwrap_or("").as_bytes(),
        supplied.as_bytes(),
    ) || token.is_none()
    {
        failures.0 += 1;
        if failures.0 >= 10 {
            failures.1 = now + 30_000;
        }
        return Err(error(401, "unauthorized", "本地接口令牌无效"));
    }
    *failures = (0, 0);
    Ok(())
}

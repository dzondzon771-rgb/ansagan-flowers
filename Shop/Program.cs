using System.Text.Encodings.Web;
using System.Text.Unicode;
using System.Threading.RateLimiting;
using Microsoft.AspNetCore.RateLimiting;

var builder = WebApplication.CreateBuilder(args);
if (int.TryParse(Environment.GetEnvironmentVariable("PORT"), out var port))
    builder.WebHost.UseUrls($"http://0.0.0.0:{port}");

builder.Services.AddRazorPages();
builder.Services.AddSingleton(HtmlEncoder.Create(UnicodeRanges.All));
builder.Services.AddDistributedMemoryCache();
builder.Services.AddSession(options =>
{
    options.IdleTimeout = TimeSpan.FromHours(2);
    options.Cookie.HttpOnly = true;
    options.Cookie.IsEssential = true;
    options.Cookie.SameSite = SameSiteMode.Lax;
});
builder.Services.AddRateLimiter(o =>
{
    o.RejectionStatusCode = 429;
    o.AddFixedWindowLimiter("forms", s =>
    {
        s.PermitLimit = 240;
        s.Window = TimeSpan.FromMinutes(1);
    });
});

string? key = Environment.GetEnvironmentVariable("SHOP_KEY");
if (string.IsNullOrWhiteSpace(key))
{
    if (Environment.GetEnvironmentVariable("PORT") != null || Environment.GetEnvironmentVariable("RENDER") != null)
        throw new InvalidOperationException("Set SHOP_KEY before running on a server.");
    key = "demo2026";
}
var db = new Store(builder.Environment.ContentRootPath, key);
if (args.Contains("--self-test"))
{
    db.SelfTest();
    return;
}
builder.Services.AddSingleton(db);
var app = builder.Build();
app.Use(async (context, next) =>
{
    context.Response.Headers["Referrer-Policy"] = "no-referrer";
    context.Response.Headers["X-Content-Type-Options"] = "nosniff";
    context.Response.Headers["Content-Security-Policy"] =
        "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'none'; frame-ancestors 'none'; base-uri 'self'";
    await next();
});
app.UseStaticFiles();
app.UseRouting();
app.UseSession();
app.UseRateLimiter();
app.MapRazorPages().RequireRateLimiting("forms");
app.MapGet("/healthz", () => Results.Ok(new { platform = "ASP.NET Core", count = db.Products().Count }));
app.MapGet("/api/products", () => db.Products());
app.Run();

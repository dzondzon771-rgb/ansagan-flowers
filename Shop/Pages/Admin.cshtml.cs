using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.RazorPages;
using System.Globalization;
using System.Security.Cryptography;
using System.Text.Json;

namespace Shop.Pages;

[ResponseCache(NoStore=true, Location=ResponseCacheLocation.None)]
public class AdminModel(Store store) : PageModel
{
    public bool Authorized => HttpContext.Session.GetString("admin")=="yes";
    public string Filter => Request.Query["stage"].ToString();
    public string Day => Request.Query["day"].ToString();
    public string Query => Request.Query["q"].ToString().Trim();
    public string Payment => Request.Query["payment"].ToString();
    public string Method => Request.Query["method"].ToString();
    public int PageNo {get; private set;}
    public int Pages {get; private set;}
    public int Matches {get; private set;}
    public List<Order> Orders {get; private set;}=[];
    public List<Order> Visible {get; private set;}=[];
    public List<decimal> Paid {get; private set;}=[];
    public string Money(decimal n)=>n.ToString("#,0.##",CultureInfo.GetCultureInfo("ru-RU"))+" ₸";
    public string Link(string stage,int page=1) => "/admin"+QueryString.Create(
        new Dictionary<string,string?> {["stage"]=stage,["day"]=Day,["q"]=Query,["method"]=Method,
            ["payment"]=Payment,["p"]=page.ToString()}.Where(x=>!string.IsNullOrEmpty(x.Value)));
    public string DateLabel(string date)=>DateTime.TryParseExact(date,"yyyy-MM-dd",CultureInfo.InvariantCulture,
        DateTimeStyles.None,out var parsed)?parsed.ToString("dd.MM.yyyy"):date;

    public void OnGet(int p=1)
    {
        if(!Authorized)return;
        Orders=store.Orders();
        Paid=Orders.Where(o=>o.PaidDay==Store.Today).Select(o=>(decimal)o.Total).ToList();
        var found=Orders.Where(o=>(Filter==""||o.Status==Filter)
            && (Day==""||o.Day==Day) && (Method==""||o.Method==Method)
            && (Payment==""||(Payment=="paid"?o.PaidDay!=null:o.PaidDay==null && o.Status!="cancelled"))
            && (o.Code.Contains(Query.TrimStart('№'),StringComparison.OrdinalIgnoreCase)
             || o.Customer.Contains(Query,StringComparison.OrdinalIgnoreCase)
             || o.Items.Any(i=>i.Flower.Name.Contains(Query,StringComparison.OrdinalIgnoreCase)))).ToList();
        Matches=found.Count;
        Pages=Math.Max(1,(Matches+19)/20);
        PageNo=Math.Clamp(p,1,Pages);
        Visible=found.Skip(20*(PageNo-1)).Take(20).ToList();
    }

    public IActionResult OnPostLogin(string? password)
    {
        if(password!=null && store.CheckPassword(password))
            HttpContext.Session.SetString("admin","yes");
        else TempData["alert"]="Құпиясөз қате. Қайта енгізіңіз.";
        return LocalRedirect("/admin");
    }

    public IActionResult OnPostLogout()
    {
        HttpContext.Session.Remove("admin");
        return LocalRedirect("/admin");
    }

    public IActionResult OnPostUpdate(string orderId,string status,bool paid,string? back)
    {
        if(!Authorized)return Unauthorized();
        if(string.IsNullOrEmpty(orderId)||string.IsNullOrEmpty(status)||!store.SetStatus(orderId,status,paid))
            return BadRequest();
        TempData["notice"]="Тапсырыс жаңартылды.";
        return LocalRedirect(back!=null&&back.StartsWith("/admin?",StringComparison.Ordinal)&&Url.IsLocalUrl(back)?back:"/admin");
    }

    public IActionResult OnPostBackup()
    {
        if(!Authorized)return Unauthorized();
        return File(store.BackupOrders(),"application/octet-stream",$"orders-{Store.Today}.afb");
    }

    public async Task<IActionResult> OnPostRestoreAsync(IFormFile? backup)
    {
        if(!Authorized)return Unauthorized();
        try
        {
            if(backup==null||backup.Length is <46 or > 25000000) throw new InvalidDataException();
            using var buffer=new MemoryStream();
            await backup.CopyToAsync(buffer);
            var n=store.RestoreOrders(buffer.ToArray());
            TempData["notice"]=$"Қалпына келтірілген тапсырыстар саны — {n}.";
        }
        catch(Exception e) when (e is InvalidDataException or CryptographicException or JsonException)
        {
            TempData["alert"]="Көшірмені оқу мүмкін болмады. Осы дүкеннің .afb файлын таңдаңыз.";
        }
        return LocalRedirect("/admin");
    }
}

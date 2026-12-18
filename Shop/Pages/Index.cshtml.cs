using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.RazorPages;
using System.Globalization;
using System.Text.Json;

namespace Shop.Pages;

public class IndexModel(Store store) : PageModel
{
    ISession Session => HttpContext.Session;
    public bool Admin => Session.GetString("admin")=="yes";
    public List<Flower> Catalog {get; private set;} = [];
    public List<Flower> Results {get; private set;} = [];
    public List<Flower> Samples => store.Samples;
    public List<Line> Cart {get; private set;} = [];
    public HashSet<int> Likes {get; private set;} = [];
    public static readonly string[] Methods = ["Жеткізу","Өзім алып кетемін"];
    public static readonly string[] Slots = ["Келісу бойынша","Таңертең","Түсте","Кешке"];
    public static readonly string[] Categories = ["Барлығы","Раушандар","Пиондар","Қызғалдақтар","Гортензиялар","Аралас гүлдер","Қорап пен себет"];
    public string Screen {get; private set;} = "";
    public int Id {get; private set;}
    public string Token {get; private set;} = "";
    public string? Error => TempData["error"] as string;
    public string Q => Request.Query["q"].ToString().Trim();
    public string Category => Request.Query["category"].FirstOrDefault()??"Барлығы";
    public string Sort => Request.Query["sort"].ToString();
    public string Low => Request.Query["min"].ToString();
    public string High => Request.Query["max"].ToString();
    public string ReturnPath => Request.Path + Request.QueryString + "#catalog";
    public string Price(decimal value) => value.ToString("#,0.##", CultureInfo.GetCultureInfo("ru-RU")) + " ₸";

    T Read<T>(string name) where T:new() => JsonSerializer.Deserialize<T>(Session.GetString(name)??"null")??new T();
    void Write<T>(string name,T value)=>Session.SetString(name,JsonSerializer.Serialize(value));
    List<Line> Basket(List<Flower> available)
    {
        var counts = Read<Dictionary<int,int>>("cart");
        return available.Where(p=>p.Active && counts.ContainsKey(p.Id)).Select(p=>new Line(p,counts[p.Id])).ToList();
    }

    public IActionResult OnGet(string view="",int id=0)
    {
        Screen = view??"";
        Id = id;
        Catalog = store.Products(Admin && Screen is "manage" or "edit");
        Cart = Basket(Catalog);
        Likes = Read<HashSet<int>>("likes");
        if (Screen=="admin" || (!Admin && Screen is "manage" or "edit")) return LocalRedirect("/admin");
        if (Screen=="checkout")
        {
            Token = Session.GetString("token")??Guid.NewGuid().ToString("N");
            Session.SetString("token",Token);
            Write("quote",Cart);
        }
        var min = int.TryParse(Low,out int a)?a:0;
        var max = int.TryParse(High,out int b)?b:1000000;
        IEnumerable<Flower> query = Catalog.Where(f=>f.Active && f.Price>=min && f.Price<=max &&
            (Screen!="likes" || Likes.Contains(f.Id)) &&
            (Category=="Барлығы" || f.Category==Category ||
             (Category=="Қорап пен себет" && f.Image is 8 or 27 or 28 or 29)) &&
            $"{f.Name} {f.Details} {f.Category}".Contains(Q,StringComparison.OrdinalIgnoreCase));
        int[] featured = [0,9,1,2,28,16,25,3,4,32,23,29];
        Results = (Sort switch
        {
            "up" => query.OrderBy(f=>f.Price),
            "down" => query.OrderByDescending(f=>f.Price),
            "name" => query.OrderBy(f=>f.Name,StringComparer.Create(CultureInfo.GetCultureInfo("kk-KZ"),true)),
            _ => query.OrderBy(f=>Array.IndexOf(featured,f.Image) is int rank && rank>=0?rank:100+f.Image)
        }).ToList();
        return Page();
    }

    public IActionResult OnPost(string op,int id=0)
    {
        var form = Request.Form;
        string Field(string key)=>form[key].ToString().Trim();
        string back=Field("back");
        if(!Url.IsLocalUrl(back))back="/#catalog";
        try
        {
            switch (op)
            {
                case "like":
                    var likes = Read<HashSet<int>>("likes");
                    if (!likes.Remove(id)) likes.Add(id);
                    Write("likes",likes);
                    return LocalRedirect(back);
                case "add": case "minus": case "remove":
                    var counts = Read<Dictionary<int,int>>("cart");
                    int n = counts.GetValueOrDefault(id);
                    n = op=="remove"?0:n+(op=="add"?1:-1);
                    if(n<=0)counts.Remove(id);
                    else if(store.Products().Any(f=>f.Id==id))counts[id]=Math.Min(n,99);
                    Write("cart",counts);
                    Session.Remove("token");
                    return LocalRedirect("/?view=cart");
                case "order":
                    back="/?view=cart";
                    string token = Field("token");
                    if(token.Length==0 || token!=Session.GetString("token"))throw new ArgumentException("Себетті қайта тексеріңіз.");
                    var lines = Basket(store.Products());
                    if(!lines.SequenceEqual(Read<List<Line>>("quote")))throw new ArgumentException("Баға өзгерді. Себетті тексеріңіз.");
                    string method=Field("method"), day=Field("day"), slot=Field("slot"), note=Field("wish");
                    if(!Methods.Contains(method) || !Slots.Contains(slot) || note.Length>180 ||
                        !DateTime.TryParseExact(day,"yyyy-MM-dd",CultureInfo.InvariantCulture,DateTimeStyles.None,out var date)
                        || date<Store.Now.Date || date>Store.Now.Date.AddDays(90))
                        throw new ArgumentException("Күн мен уақытты тексеріңіз.");
                    string customer=Field("customer"), phone=Field("phone");
                    back="/?view=checkout";
                    if(customer.Length>60 || customer.Any(char.IsControl))
                        throw new ArgumentException("Атыңызды тексеріңіз.");
                    if(phone.Length>0)
                    {
                        if(phone.Length>30 || phone.Any(c=>!char.IsAsciiDigit(c) && !"+- ()".Contains(c)))
                            throw new ArgumentException("Телефон нөмірін тексеріңіз.");
                        phone=new string(phone.Where(char.IsAsciiDigit).ToArray());
                        if(phone.Length==10) phone="7"+phone;
                        if(phone.Length==11 && phone.StartsWith('8')) phone="7"+phone[1..];
                        if(phone.Length!=11 || !phone.StartsWith('7'))
                            throw new ArgumentException("Нөмірді +7 700 000 00 00 түрінде енгізіңіз.");
                    }
                    var order=store.Place(token,lines,method,day,slot,customer,phone);
                    Session.Remove("cart");
                    Session.Remove("token");
                    Session.Remove("quote");
                    return Redirect(order.WhatsApp(note));
            }
            if(!Admin)return Unauthorized();
            if(op=="save")
            {
                back="/?view=edit&id="+id;
                if(!int.TryParse(Field("price"),out int price)||!int.TryParse(Field("image"),out int image))
                    throw new ArgumentException("Баға немесе сурет қате.");
                store.Save(new Flower(id,Field("name"),Field("details"),Field("category"),price,image,Field("active")=="1"));
                return LocalRedirect("/?view=manage");
            }
            return BadRequest();
        }
        catch (ArgumentException e)
        {
            TempData["error"]=e.Message;
            return LocalRedirect(back);
        }
    }
}

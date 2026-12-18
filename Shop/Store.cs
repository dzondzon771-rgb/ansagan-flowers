using System.Text.Json;
using Microsoft.Data.Sqlite;

public record Flower(int Id, string Name, string Details, string Category, int Price, int Image, bool Active = true);
public record Line(Flower Flower, int Count)
{
    public long Sum => (long)Flower.Price * Count;
}
public record Order(string Id, List<Line> Items, string Method, string Day, string Slot,
    string Status, string? PaidDay, string Created, string Customer = "", string Phone = "")
{
    public string Code => Id[..8].ToUpperInvariant();
    public long Total => Items.Sum(i => i.Sum);
    public string WhatsApp(string note)
    {
        var lines = new List<string> { "Сәлеметсіз бе! Гүлге тапсырыс бергім келеді.", "Тапсырыс №" + Code };
        lines.AddRange(Items.Select(i => $"{i.Flower.Name} × {i.Count} — {i.Sum} ₸"));
        if (Customer.Length>0) lines.Add("Атым: "+Customer);
        lines.Add($"Барлығы: {Total} ₸");
        lines.Add($"{Method} · {Day} · {Slot}");
        if (!string.IsNullOrWhiteSpace(note)) lines.Add("Ашықхатқа: " + note);
        lines.Add("Тапсырысты растай аласыз ба?");
        return "https://wa.me/77088458107?text=" + Uri.EscapeDataString(string.Join("\n", lines));
    }
}

public partial class Store
{
    readonly string connectionString;
    readonly string password;
    readonly object gate = new();
    public static DateTime Now => DateTime.UtcNow.AddHours(5);
    public static string Today => Now.ToString("yyyy-MM-dd");
    public List<Flower> Samples { get; }
    public bool CheckPassword(string value) => value == password;

    public Store(string path, string key)
    {
        password = key;
        string file = Path.Combine(path, "shop.sqlite");
        if (Environment.GetCommandLineArgs().Contains("--self-test"))
            file = Path.Combine(Path.GetTempPath(), Guid.NewGuid() + ".sqlite");
        connectionString = new SqliteConnectionStringBuilder { DataSource = file }.ToString();
        Samples = JsonSerializer.Deserialize<List<Flower>>(File.ReadAllText(Path.Combine(path, "catalog.json")))!;
        using var con = Open();
        using var tx = con.BeginTransaction();
        using var cmd = con.CreateCommand();
        cmd.Transaction = tx;
        cmd.CommandText = """
            CREATE TABLE IF NOT EXISTS flowers (
                id INTEGER PRIMARY KEY, name TEXT NOT NULL, details TEXT NOT NULL,
                category TEXT NOT NULL, price INTEGER NOT NULL CHECK(price>0),
                image INTEGER NOT NULL, active INTEGER NOT NULL);
            CREATE TABLE IF NOT EXISTS orders (
                id TEXT PRIMARY KEY, items TEXT NOT NULL, method TEXT NOT NULL,
                day TEXT NOT NULL, slot TEXT NOT NULL, status TEXT NOT NULL,
                paidDay TEXT, created TEXT NOT NULL);
            """;
        cmd.ExecuteNonQuery();
        foreach (var field in new[]{"customer","phone"})
        {
            cmd.CommandText = $"SELECT COUNT(*) FROM pragma_table_info('orders') WHERE name='{field}'";
            if ((long)cmd.ExecuteScalar()! == 0)
            {
                cmd.CommandText = $"ALTER TABLE orders ADD COLUMN {field} TEXT NOT NULL DEFAULT ''";
                cmd.ExecuteNonQuery();
            }
        }
        cmd.CommandText = "SELECT COUNT(*) FROM flowers";
        if ((long)cmd.ExecuteScalar()! == 0)
            foreach (var f in Samples) SaveFlower(f, con, tx, true);
        cmd.CommandText = "UPDATE orders SET status='accepted' WHERE status='paid'";
        cmd.ExecuteNonQuery();
        tx.Commit();
    }

    SqliteConnection Open()
    {
        var con = new SqliteConnection(connectionString);
        con.Open();
        return con;
    }

    public List<Flower> Products(bool includeHidden = false)
    {
        using var con = Open();
        using var cmd = con.CreateCommand();
        cmd.CommandText = "SELECT id,name,details,category,price,image,active FROM flowers"
            + (includeHidden ? "" : " WHERE active=1") + " ORDER BY id";
        using var reader = cmd.ExecuteReader();
        var list = new List<Flower>();
        while (reader.Read())
            list.Add(new(reader.GetInt32(0),reader.GetString(1),reader.GetString(2),
                reader.GetString(3),reader.GetInt32(4),reader.GetInt32(5),reader.GetBoolean(6)));
        return list;
    }

    public void Save(Flower f)
    {
        if (f.Price is < 1 or > 1000000 || f.Image < 0 || f.Image >= Samples.Count ||
            new[]{f.Name,f.Details,f.Category}.Any(s=>string.IsNullOrWhiteSpace(s) || s.Length>80))
            throw new ArgumentException("Атауын, бағасын және құрамын тексеріңіз.");
        lock (gate)
        {
            using var con = Open();
            SaveFlower(f, con, null, f.Id == 0);
        }
    }

    static void SaveFlower(Flower f, SqliteConnection con, SqliteTransaction? tx, bool insert)
    {
        using var cmd = con.CreateCommand();
        cmd.Transaction = tx;
        cmd.CommandText = insert
            ? "INSERT INTO flowers VALUES($id,$name,$details,$category,$price,$image,$active)"
            : "UPDATE flowers SET name=$name,details=$details,category=$category,price=$price,image=$image,active=$active WHERE id=$id";
        cmd.Parameters.AddWithValue("$id", f.Id == 0 ? DBNull.Value : f.Id);
        cmd.Parameters.AddWithValue("$name", f.Name);
        cmd.Parameters.AddWithValue("$details", f.Details);
        cmd.Parameters.AddWithValue("$category", f.Category);
        cmd.Parameters.AddWithValue("$price", f.Price);
        cmd.Parameters.AddWithValue("$image", f.Image);
        cmd.Parameters.AddWithValue("$active", f.Active);
        if (cmd.ExecuteNonQuery()!=1) throw new ArgumentException("Гүл табылмады.");
    }

    // Чекке сатылған кездегі атау мен бағаны көшіреміз.
    public Order Place(string id, List<Line> items, string method, string day, string slot, string customer="", string phone="")
    {
        lock (gate)
        {
            var products = Products();
            if (items.Count is 0 or > 50 || items.Any(i=>i.Count is <1 or >99 || !products.Contains(i.Flower)))
                throw new ArgumentException("Каталог өзгерді. Себетті қайта тексеріңіз.");
            using var con = Open();
            var order = new Order(id,items,method,day,slot,"new",null,Now.ToString("yyyy-MM-dd HH:mm:ss"),customer,phone);
            if (!InsertOrder(order,con,null)) throw new ArgumentException("Бұл өтінім сақталған. Себетке оралыңыз.");
            return order;
        }
    }

    static bool InsertOrder(Order order, SqliteConnection con, SqliteTransaction? tx)
    {
        using var cmd = con.CreateCommand();
        cmd.Transaction=tx;
        cmd.CommandText = """
            INSERT OR IGNORE INTO orders(id,items,method,day,slot,status,paidDay,created,customer,phone)
            VALUES($id,$items,$method,$day,$slot,$status,$paidDay,$created,$customer,$phone)
            """;
        cmd.Parameters.AddWithValue("$id",order.Id);
        cmd.Parameters.AddWithValue("$items",JsonSerializer.Serialize(order.Items));
        cmd.Parameters.AddWithValue("$method",order.Method);
        cmd.Parameters.AddWithValue("$day",order.Day);
        cmd.Parameters.AddWithValue("$slot",order.Slot);
        cmd.Parameters.AddWithValue("$status",order.Status);
        cmd.Parameters.AddWithValue("$paidDay",(object?)order.PaidDay??DBNull.Value);
        cmd.Parameters.AddWithValue("$created",order.Created);
        cmd.Parameters.AddWithValue("$customer",order.Customer);
        cmd.Parameters.AddWithValue("$phone",order.Phone);
        return cmd.ExecuteNonQuery()==1;
    }

    public List<Order> Orders()
    {
        using var con = Open();
        using var cmd = con.CreateCommand();
        cmd.CommandText = "SELECT id,items,method,day,slot,status,paidDay,created,customer,phone FROM orders ORDER BY created DESC,rowid DESC";
        using var r = cmd.ExecuteReader();
        var list = new List<Order>();
        while (r.Read())
            list.Add(new(r.GetString(0),JsonSerializer.Deserialize<List<Line>>(r.GetString(1))!,
                r.GetString(2),r.GetString(3),r.GetString(4),r.GetString(5),
                r.IsDBNull(6)?null:r.GetString(6),r.GetString(7),r.GetString(8),r.GetString(9)));
        return list;
    }

    public static readonly Dictionary<string,string> Stages = new()
    {
        ["new"]="Жаңа", ["accepted"]="Қабылданды", ["ready"]="Дайын",
        ["completed"]="Берілді", ["cancelled"]="Бас тартылды"
    };

    public bool SetStatus(string id, string status, bool paid)
    {
        if (!Stages.ContainsKey(status)) return false;
        using var con = Open();
        using var cmd = con.CreateCommand();
        // Мәртебе ауысқанда бұрынғы төлем күнін сақтаймыз.
        cmd.CommandText = """
            UPDATE orders SET status=$state,
            paidDay=CASE WHEN $paid THEN COALESCE(paidDay,$today) ELSE NULL END WHERE id=$id
            """;
        cmd.Parameters.AddWithValue("$id", id);
        cmd.Parameters.AddWithValue("$state", status);
        cmd.Parameters.AddWithValue("$paid", paid && status!="cancelled");
        cmd.Parameters.AddWithValue("$today", Today);
        return cmd.ExecuteNonQuery()==1;
    }

    public void SelfTest()
    {
        var list = Products();
        if (list.Count!=36) throw new Exception("Catalog");
        var rose = list.Single(p=>p.Id==2);
        var o = Place(Guid.NewGuid().ToString(), [new(rose,2),new(list[0],1)], "Жеткізу", Today, "Түсте");
        Save(rose with { Price=100, Active=false });
        SetStatus(o.Id,"ready",true);
        if (Products().Count!=35 || Orders().Single().Total!=68300 || Orders().Single().PaidDay!=Today
            || !o.WhatsApp("").StartsWith("https://wa.me/77088458107?text=")) throw new Exception("Order");
        SetStatus(o.Id,"cancelled",false);
        if (Orders().Single().PaidDay!=null) throw new Exception("Status");
        if (RestoreOrders(BackupOrders())!=0) throw new Exception("Duplicate import");
        Console.WriteLine("C# test passed: catalog, sale, price history, WhatsApp, payment, cancellation.");
    }
}

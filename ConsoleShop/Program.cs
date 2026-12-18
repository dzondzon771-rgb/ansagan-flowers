using System.Text;
using System.Text.Json;
using System.Text.Json.Serialization;

record Flower(int Id, string Name, int Price);
record Item(string Name, int Price, int Count);
record Sale(DateTime Time, List<Item> Items)
{
    [JsonIgnore]
    public decimal Total => Items.Sum(x => (decimal)x.Price * x.Count);
}

class Store
{
    public required List<Flower> Flowers { get; set; }
    public required List<Sale> Sales { get; set; }
}

class Program
{
    const string FileName = "shop.txt";
    const int MaxPrice = 1000000;
    static Store data = new() { Flowers = new(), Sales = new() };

    static void Main()
    {
        Console.InputEncoding = Console.OutputEncoding = new UTF8Encoding(false);
        try
        {
            Load();
            while (true)
            {
                Console.WriteLine("\nГҮЛ ДҮКЕНІ\n1. Тізім   2. Қосу   3. Өзгерту   4. Өшіру");
                Console.WriteLine("5. Іздеу   6. Баға бойынша сүзу   7. Сұрыптау");
                Console.WriteLine("8. Гүл шоғы және сатылым   9. Күндік есеп   0. Шығу");
                switch (Number("Таңдау", 0, 9))
                {
                    case 0: return;
                    case 1: Show(data.Flowers); break;
                    case 2: Edit(null); break;
                    case 3: if (Select() is Flower f) Edit(f); break;
                    case 4: Delete(); break;
                    case 5: Search(); break;
                    case 6: Filter(); break;
                    case 7: Sort(); break;
                    case 8: Bouquet(); break;
                    case 9: Report(); break;
                }
            }
        }
        catch (EndOfStreamException) { Console.WriteLine("Енгізу аяқталды."); }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException or JsonException or InvalidDataException)
        {
            Console.WriteLine("Файл қатесі. Соңғы өзгеріс сақталмады. " + e.Message);
            Environment.ExitCode = 1;
        }
    }

    static string Read(string prompt)
    {
        Console.Write(prompt + ": ");
        return Console.ReadLine()?.Trim() ?? throw new EndOfStreamException();
    }

    static int Number(string prompt, int min, int max)
    {
        while (true)
        {
            if (int.TryParse(Read(prompt), out int n) && n >= min && n <= max) return n;
            Console.WriteLine($"{min} мен {max} аралығындағы бүтін сан енгізіңіз.");
        }
    }

    static bool ValidName(string? name) =>
        !string.IsNullOrWhiteSpace(name) && name.Length <= 50 && !name.Any(char.IsControl);

    static void Show(IEnumerable<Flower> flowers)
    {
        Console.WriteLine("ID   Атауы | Бір данасының бағасы");
        bool empty = true;
        foreach (Flower f in flowers)
        {
            Console.WriteLine($"{f.Id,-4} {f.Name} | {f.Price} ₸");
            empty = false;
        }
        if (empty) Console.WriteLine("Тізім бос.");
    }

    static Flower? Select()
    {
        Show(data.Flowers);
        if (data.Flowers.Count == 0) return null;
        while (true)
        {
            int id = Number("Гүл ID (0 — қайту)", 0, int.MaxValue);
            if (id == 0) return null;
            Flower? f = data.Flowers.Find(x => x.Id == id);
            if (f != null) return f;
            Console.WriteLine("Мұндай ID жоқ.");
        }
    }

    static void Edit(Flower? old)
    {
        string name;
        while (true)
        {
            name = Read("Атауы (1–50 таңба)");
            if (ValidName(name) && !data.Flowers.Any(x => x != old &&
                x.Name.Equals(name, StringComparison.OrdinalIgnoreCase))) break;
            Console.WriteLine("Атау жарамсыз немесе қайталанады.");
        }
        int price = Number("Бағасы (₸)", 1, MaxPrice);
        if (old == null)
        {
            int id = 1;
            while (data.Flowers.Any(x => x.Id == id)) id++;
            data.Flowers.Add(new Flower(id, name, price));
        }
        else data.Flowers[data.Flowers.IndexOf(old)] = new Flower(old.Id, name, price);
        Save();
    }

    static void Delete()
    {
        Flower? f = Select();
        if (f == null || Number($"{f.Name} өшірілсін бе? 1 — иә, 0 — жоқ", 0, 1) == 0) return;
        data.Flowers.Remove(f);
        Save();
    }

    static void Search()
    {
        string key;
        do { key = Read("Атаудың бір бөлігін енгізіңіз"); } while (key.Length == 0);
        Show(data.Flowers.Where(x => x.Name.Contains(key, StringComparison.OrdinalIgnoreCase)));
    }

    static void Filter()
    {
        int low = Number("Ең төмен баға", 0, MaxPrice);
        int high = Number("Ең жоғары баға", low, MaxPrice);
        Show(data.Flowers.Where(x => x.Price >= low && x.Price <= high));
    }

    static void Sort()
    {
        int mode = Number("1 — атауы, 2 — арзаны алдымен, 3 — қымбаты алдымен", 1, 3);
        Show(mode switch
        {
            1 => data.Flowers.OrderBy(x => x.Name, StringComparer.Create(
                System.Globalization.CultureInfo.GetCultureInfo("kk-KZ"), true)),
            2 => data.Flowers.OrderBy(x => x.Price),
            _ => data.Flowers.OrderByDescending(x => x.Price)
        });
    }

    static void Bouquet()
    {
        var items = new List<Item>();
        while (Select() is Flower f)
        {
            int count = Number("Дана саны", 1, 1000);
            // Сатылымда сол сәттегі атау мен бағаны сақтаймыз.
            items.Add(new Item(f.Name, f.Price, count));
            foreach (var i in items)
                Console.WriteLine($"{i.Name}  {i.Count} × {i.Price} = {i.Count * i.Price} ₸");
            Console.WriteLine($"Шоқ құны: {items.Sum(i => (decimal)i.Price * i.Count)} ₸");
            switch (Number("1 — тағы қосу, 2 — сату, 0 — бас тарту", 0, 2))
            {
                case 0: return;
                case 1: continue;
                case 2:
                    data.Sales.Add(new Sale(DateTime.Now, items));
                    Save();
                    Console.WriteLine("Сатылым тіркелді.");
                    return;
            }
        }
    }

    static void Report()
    {
        DateTime today = DateTime.Today;
        var sales = data.Sales.Where(s => s.Time.Date == today).ToList();
        Console.WriteLine($"Күн: {today:dd.MM.yyyy} | Чек саны: {sales.Count}");
        foreach (var s in sales)
            Console.WriteLine($"{s.Time:HH:mm:ss}  {s.Total} ₸  " +
                string.Join(", ", s.Items.Select(i => $"{i.Name} × {i.Count}")));
        Console.WriteLine($"Күндік түсім: {sales.Sum(s => s.Total)} ₸");
        if (sales.Count == 0) return;
        Console.WriteLine($"Орташа чек: {sales.Average(s => s.Total):0.00} ₸");
        Console.WriteLine($"Ең аз чек: {sales.Min(s => s.Total)} ₸");
        Console.WriteLine($"Ең үлкен чек: {sales.Max(s => s.Total)} ₸");
    }

    static void Save()
    {
        var options = new JsonSerializerOptions { WriteIndented = true,
            Encoder = System.Text.Encodings.Web.JavaScriptEncoder.Create(System.Text.Unicode.UnicodeRanges.All) };
        File.WriteAllText(FileName + ".tmp", JsonSerializer.Serialize(data, options));
        File.Move(FileName + ".tmp", FileName, true);
        Console.WriteLine("Сақталды.");
    }

    static void Load()
    {
        if (!File.Exists(FileName))
        {
            data.Flowers.AddRange(new Flower[] { new(1, "Раушан", 800),
                new(2, "Қызғалдақ", 500), new(3, "Лалагүл", 1200) });
            Save();
            return;
        }
        Store? d = JsonSerializer.Deserialize<Store>(File.ReadAllText(FileName));
        if (d?.Flowers == null || d.Sales == null ||
            d.Flowers.Any(f => f == null || f.Id <= 0 || !ValidName(f.Name) || f.Price is < 1 or > MaxPrice) ||
            d.Flowers.Select(f => f.Id).Distinct().Count() != d.Flowers.Count ||
            d.Flowers.Select(f => f.Name).Distinct(StringComparer.OrdinalIgnoreCase).Count() != d.Flowers.Count ||
            d.Sales.Any(s => s == null || s.Time == default || s.Items == null || s.Items.Count == 0 ||
                s.Items.Any(i => i == null || !ValidName(i.Name) || i.Price is < 1 or > MaxPrice || i.Count is < 1 or > 1000)))
            throw new InvalidDataException("shop.txt ішіндегі деректер жарамсыз.");
        data = d;
    }
}

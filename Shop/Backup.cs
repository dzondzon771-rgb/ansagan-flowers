using System.Security.Cryptography;
using System.Text.Json;

public partial class Store
{
    // Формат файла: соль (16), nonce (12), зашифрованный JSON, тег GCM (16).
    AesGcm Cipher(byte[] data)
    {
        var key = Rfc2898DeriveBytes.Pbkdf2(password, data.AsSpan(0,16), 160000, HashAlgorithmName.SHA256, 32);
        return new AesGcm(key,16);
    }

    public byte[] BackupOrders()
    {
        byte[] plain=JsonSerializer.SerializeToUtf8Bytes(Orders());
        byte[] data=new byte[plain.Length+44];
        RandomNumberGenerator.Fill(data.AsSpan(0,28));
        using var cipher=Cipher(data);
        cipher.Encrypt(data.AsSpan(16,12),plain,data.AsSpan(28,plain.Length),data.AsSpan(data.Length-16));
        return data;
    }

    public int RestoreOrders(byte[] data)
    {
        if(data.Length<46) throw new InvalidDataException();
        using var cipher=Cipher(data);
        var plain=new byte[data.Length-44];
        cipher.Decrypt(data.AsSpan(16,12),data.AsSpan(28,plain.Length),data.AsSpan(data.Length-16),plain);
        var orders=JsonSerializer.Deserialize<List<Order>>(plain)??throw new InvalidDataException();
        lock(gate)
        {
            using var con=Open();
            using var tx=con.BeginTransaction();
            int count=0;
            foreach(var order in orders.AsEnumerable().Reverse())
            {
                if(!Guid.TryParse(order.Id,out _) || !Stages.ContainsKey(order.Status)
                    || order.Items.Count==0) throw new InvalidDataException();
                if(InsertOrder(order,con,tx)) count++;
            }
            tx.Commit();
            return count;
        }
    }
}

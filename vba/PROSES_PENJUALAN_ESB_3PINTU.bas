Attribute VB_Name = "Module1"
Option Explicit

' Awal nama file Sales hasil download. Angka di belakangnya boleh berbeda tiap hari.
Private Const AWALAN_NAMA_SALES As String = "Sales Material Usage Report_WMBPADMIN"
' Konfigurasi Sistem 3 Pintu (Anti-Ganti Tanggal via GitHub)
Private Const URL_STATUS_GITHUB As String = "https://raw.githubusercontent.com/storewizzmie-dev/SO-WM/main/status.txt"
Private Const REG_APP As String = "SO_WM_GATE"
Private Const REG_SEC As String = "License"
Private Const REG_LOCK As String = "Locked"
Private Const REG_LAST As String = "LastSrvDate"
Private Const PROP_LOCK As String = "SO_WM_LCK"

Sub PROSES_PENJUALAN_ESB_FIX()

    Dim wbSales As Workbook, wsSales As Worksheet, wsTujuan As Worksheet
    Dim arrSales As Variant
    Dim dictPack As Object      ' total qty yang satuannya Pack, per nama barang
    Dim dictLain As Object      ' total qty satuan selain Pack, per nama barang
    Dim i As Long, j As Long
    Dim curName As String, curUnit As String
    Dim rName As String, rUnit As String
    Dim qty As Double
    Dim nTuj As String, uTuj As String
    Dim totalPack As Double, totalPorsi As Double, grandTotal As Double
    Dim hasPorsi As Boolean, adaData As Boolean
    Dim lastRowS As Long, lastRowT As Long, barisAwal As Long
    Dim tidakAda As String
    Dim sudahTerbuka As Boolean
    Dim pathSales As String
    Dim namaSumber As String

    If Not MasihBerlaku() Then Exit Sub

    Application.ScreenUpdating = False
    Application.EnableEvents = False

    '========================================
    ' 1. BUKA FILE SALES & SHEET TUJUAN
    '========================================
    Set wsTujuan = ThisWorkbook.Worksheets("HITUNG-HITUNGAN DARI ESB")

    ' Urutan: (1) pakai file Sales yang sudah terbuka, kalau ada;
    '         (2) kalau belum, cari di folder yang sama dengan file ini
    '             file berawalan "Sales Material Usage Report_WMBPADMIN" yang paling baru
    '             (atau Sales.xlsx), buka hanya-baca, lalu tutup lagi setelah dibaca.
    Set wbSales = CariSalesTerbuka()

    If Not wbSales Is Nothing Then
        sudahTerbuka = True
    Else
        If ThisWorkbook.Path = "" Then
            MsgBox "File ini belum pernah disimpan, jadi folder file Sales tidak diketahui." & vbCrLf & _
                   "Simpan file ini dulu, atau buka file Sales secara manual.", vbExclamation
            GoTo Selesai
        End If

        pathSales = CariFileSalesTerbaru(ThisWorkbook.Path)
        If pathSales = "" Then
            MsgBox "File Sales tidak ditemukan di folder:" & vbCrLf & ThisWorkbook.Path & vbCrLf & vbCrLf & _
                   "Nama file harus diawali: " & AWALAN_NAMA_SALES & vbCrLf & _
                   "(atau bernama Sales.xlsx)", vbExclamation
            GoTo Selesai
        End If

        On Error Resume Next
        Set wbSales = Workbooks.Open(Filename:=pathSales, ReadOnly:=True, UpdateLinks:=0)
        On Error GoTo 0

        If wbSales Is Nothing Then
            MsgBox "File Sales gagal dibuka:" & vbCrLf & pathSales, vbExclamation
            GoTo Selesai
        End If
        sudahTerbuka = False
    End If

    namaSumber = wbSales.Name

    ' Sheet "Report"; kalau namanya beda, pakai sheet pertama
    On Error Resume Next
    Set wsSales = wbSales.Worksheets("Report")
    If wsSales Is Nothing Then Set wsSales = wbSales.Worksheets(1)
    On Error GoTo 0

    If wsSales Is Nothing Then
        MsgBox "Sheet data tidak ditemukan di " & namaSumber & ".", vbExclamation
        If Not sudahTerbuka Then wbSales.Close SaveChanges:=False
        ThisWorkbook.Activate
        GoTo Selesai
    End If

    '========================================
    ' 2. BACA SEMUA DATA SALES, JUMLAHKAN PER NAMA BARANG
    '========================================
    Set dictPack = CreateObject("Scripting.Dictionary")
    Set dictLain = CreateObject("Scripting.Dictionary")

    lastRowS = wsSales.Cells(wsSales.Rows.Count, "F").End(xlUp).Row
    If lastRowS < 1 Then lastRowS = 1

    ' Value2 = angka asli (Double), tidak berubah jadi teks sesuai pengaturan regional.
    ' Selalu mulai dari A1 supaya nomor kolom = huruf kolom (B=2, E=5, F=6).
    arrSales = wsSales.Range("A1:G" & lastRowS).Value2

    ' Data sudah di memori (arrSales), jadi Sales.xlsx boleh ditutup kalau tadi dibuka otomatis.
    If Not sudahTerbuka Then
        wbSales.Close SaveChanges:=False
        ThisWorkbook.Activate
    End If

    curName = ""
    curUnit = ""

    For i = 1 To UBound(arrSales, 1)
        rName = NormalisasiNama(arrSales(i, 2))
        rUnit = NormalisasiUnit(arrSales(i, 5))

        ' Jika nama/satuan kosong (karena merged), pakai yang sebelumnya
        If rName <> "" Then curName = rName
        If rUnit <> "" Then curUnit = rUnit

        If curName <> "" Then
            If AmbilQty(arrSales(i, 6), qty) Then
                If InStr(1, curUnit, "PACK", vbTextCompare) > 0 Then
                    Tambah dictPack, curName, qty
                Else
                    Tambah dictLain, curName, qty
                End If
            End If
        End If
    Next i

    '========================================
    ' 3. TULIS KE SHEET TUJUAN
    '========================================
    ' Baris data dimulai tepat di bawah judul kolom "Product Name" (kolom B),
    ' jadi tetap benar walaupun baris judul dipindah / dihapus.
    barisAwal = CariBarisAwal(wsTujuan)
    If barisAwal = 0 Then
        MsgBox "Judul kolom 'Product Name' tidak ditemukan di kolom B sheet HITUNG-HITUNGAN DARI ESB.", vbExclamation
        GoTo Selesai
    End If

    lastRowT = wsTujuan.Cells(wsTujuan.Rows.Count, "B").End(xlUp).Row
    If lastRowT < barisAwal Then lastRowT = barisAwal
    wsTujuan.Range("K" & barisAwal & ":K" & lastRowT).ClearContents

    For i = barisAwal To lastRowT
        nTuj = NormalisasiNama(wsTujuan.Cells(i, "B").Value)
        uTuj = NormalisasiUnit(wsTujuan.Cells(i, "F").Value)

        If nTuj = "" Then GoTo NextRow
        ' Kosongkan Fresh Milk & Tong Tji
        If InStr(1, nTuj, "TONG TJI", vbTextCompare) > 0 Or InStr(1, nTuj, "FRESH MILK", vbTextCompare) > 0 Then GoTo NextRow

        totalPack = nilai(dictPack, nTuj)
        totalPorsi = nilai(dictLain, nTuj)
        adaData = dictPack.Exists(nTuj) Or dictLain.Exists(nTuj)

        '--- LOGIKA 7 PRODUK WIP KHUSUS (Bola Keju, Ceker, dll) ---
        If ApakahWIPKonversiPorsi(nTuj) Then
            ' Total porsi = (Pack x 10) + Porsi
            grandTotal = (totalPack * 10) + totalPorsi

            ' Cek apakah di sheet tujuan ada baris "PORSI" untuk produk ini
            hasPorsi = False
            For j = barisAwal To lastRowT
                If NormalisasiNama(wsTujuan.Cells(j, "B").Value) = nTuj Then
                    If InStr(1, NormalisasiUnit(wsTujuan.Cells(j, "F").Value), "PORSI", vbTextCompare) > 0 Or _
                       InStr(1, NormalisasiUnit(wsTujuan.Cells(j, "F").Value), "PCS", vbTextCompare) > 0 Then
                        hasPorsi = True
                        Exit For
                    End If
                End If
            Next j

            If hasPorsi Then
                ' Ada baris Porsi: tulis di baris Porsi saja. Baris Pack dibiarkan kosong.
                If InStr(1, uTuj, "PORSI", vbTextCompare) > 0 Or InStr(1, uTuj, "PCS", vbTextCompare) > 0 Then
                    If adaData Then
                        TulisK wsTujuan, i, grandTotal
                    Else
                        tidakAda = tidakAda & vbCrLf & "- " & Trim(CStr(wsTujuan.Cells(i, "B").Value))
                    End If
                End If
            Else
                ' Hanya ada baris Pack: tulis jumlah Pack apa adanya
                If InStr(1, uTuj, "PACK", vbTextCompare) > 0 Then
                    If adaData Then
                        TulisK wsTujuan, i, totalPack
                    Else
                        tidakAda = tidakAda & vbCrLf & "- " & Trim(CStr(wsTujuan.Cells(i, "B").Value))
                    End If
                End If
            End If

        '--- LOGIKA PRODUK BIASA (Beras, Ayam, Mie, dll): salin angka dari Sales ---
        Else
            If adaData Then
                TulisK wsTujuan, i, totalPack + totalPorsi
            Else
                tidakAda = tidakAda & vbCrLf & "- " & Trim(CStr(wsTujuan.Cells(i, "B").Value))
            End If
        End If

NextRow:
    Next i

    Application.ScreenUpdating = True
    Application.EnableEvents = True

    If tidakAda <> "" Then
        MsgBox "Proses selesai." & vbCrLf & "Sumber: " & namaSumber & vbCrLf & vbCrLf & _
               "Barang berikut tidak ditemukan di file Sales:" & tidakAda, vbInformation, "Selesai"
    Else
        MsgBox "Proses penjualan ESB berhasil diselesaikan." & vbCrLf & "Sumber: " & namaSumber, vbInformation, "Selesai"
    End If

Selesai:
    Application.ScreenUpdating = True
    Application.EnableEvents = True
    Exit Sub
End Sub


'==================================================
' MASA BERLAKU - SISTEM 3 PINTU (ANTI-GANTI TANGGAL)
'==================================================
' Pintu 1: Cek kunci permanen di Registry Windows & properti workbook
' Pintu 2: Wajib tersambung internet -> ambil tanggal server asli + status.txt dari GitHub
' Pintu 3: Validasi status AKTIF dan bandingkan tanggal server asli vs batas expired
Private Function MasihBerlaku() As Boolean
    Dim bodyText As String
    Dim hdrDate As String
    Dim httpStatus As Long
    Dim tglServer As Date
    Dim tglBatas As Date
    Dim parsedLimit As Date
    Dim statusAktif As String
    Dim parts() As String
    Dim srvNum As Long
    Dim lastNum As Long

    MasihBerlaku = False

    '--- PINTU 1: Cek kunci permanen di laptop & workbook ---
    If GetSetting(REG_APP, REG_SEC, REG_LOCK, "") = "1" Or CekKunciWorkbook() Then
        MsgBox "Masa berlaku makro telah berakhir. Tombol SALIN tidak dapat digunakan lagi.", vbExclamation, "Masa Berlaku Habis"
        Exit Function
    End If

    '--- PINTU 2: Wajib tersambung internet -> baca tanggal server & status.txt ---
    If Not AmbilStatusOnline(URL_STATUS_GITHUB, httpStatus, bodyText, hdrDate) Then
        MsgBox "Koneksi internet diperlukan untuk menjalankan tombol SALIN." & vbCrLf & _
               "Pastikan perangkat tersambung ke internet lalu coba lagi.", vbExclamation, "Koneksi Diperlukan"
        Exit Function
    End If

    If httpStatus <> 200 Then
        MsgBox "Akses makro tidak aktif atau file izin tidak ditemukan di server.", vbExclamation, "Akses Ditolak"
        Exit Function
    End If

    If Not ParseHttpDateWIB(hdrDate, tglServer) Then
        MsgBox "Gagal memverifikasi tanggal server. Silakan coba lagi.", vbExclamation, "Verifikasi Gagal"
        Exit Function
    End If

    '--- PINTU 3: Validasi status AKTIF & bandingkan tanggal server vs batas expired ---
    bodyText = Replace(Replace(bodyText, vbCr, ""), vbLf, "")
    bodyText = Trim$(bodyText)
    If bodyText = "" Then
        MsgBox "Akses makro telah dinonaktifkan.", vbExclamation, "Akses Nonaktif"
        Exit Function
    End If

    parts = Split(bodyText, "|")
    statusAktif = UCase$(Trim$(parts(0)))

    tglBatas = DateSerial(2027, 2, 1)
    If UBound(parts) >= 1 Then
        If ParseIsoDate(Trim$(parts(1)), parsedLimit) Then
            tglBatas = parsedLimit
        End If
    End If

    If statusAktif <> "AKTIF" Then
        MsgBox "Akses makro telah dinonaktifkan oleh pemilik.", vbExclamation, "Akses Nonaktif"
        Exit Function
    End If

    srvNum = CLng(Year(tglServer)) * 10000& + CLng(Month(tglServer)) * 100& + CLng(Day(tglServer))
    lastNum = CLng(Val(GetSetting(REG_APP, REG_SEC, REG_LAST, "0")))
    If lastNum > 0 And srvNum < lastNum Then
        MsgBox "Verifikasi waktu tidak valid. Akses ditolak.", vbExclamation, "Verifikasi Gagal"
        Exit Function
    End If

    If tglServer > tglBatas Then
        On Error Resume Next
        SaveSetting REG_APP, REG_SEC, REG_LOCK, "1"
        KunciWorkbook
        On Error GoTo 0
        MsgBox "Masa berlaku makro telah berakhir (" & Format$(tglBatas, "dd-mm-yyyy") & ")." & vbCrLf & _
               "Tombol SALIN tidak dapat digunakan lagi.", vbExclamation, "Masa Berlaku Habis"
        Exit Function
    End If

    On Error Resume Next
    SaveSetting REG_APP, REG_SEC, REG_LAST, CStr(srvNum)
    On Error GoTo 0

    MasihBerlaku = True
End Function

Private Function AmbilStatusOnline(ByVal baseUrl As String, ByRef httpStatus As Long, ByRef bodyText As String, ByRef hdrDate As String) As Boolean
    Dim http As Object
    Dim reqUrl As String
    Dim nonce As String
    AmbilStatusOnline = False
    httpStatus = 0
    bodyText = ""
    hdrDate = ""

    Randomize
    nonce = CStr(CLng(Timer * 100)) & CStr(Int(Rnd() * 90000) + 10000)
    reqUrl = baseUrl & "?t=" & nonce

    On Error Resume Next
    Set http = CreateObject("WinHttp.WinHttpRequest.5.1")
    If Not http Is Nothing Then
        http.SetTimeouts 5000, 5000, 8000, 8000
    Else
        Set http = CreateObject("MSXML2.ServerXMLHTTP.6.0")
    End If
    If http Is Nothing Then
        Set http = CreateObject("MSXML2.XMLHTTP")
    End If
    If http Is Nothing Then
        On Error GoTo 0
        Exit Function
    End If

    Err.Clear
    http.Open "GET", reqUrl, False
    http.SetRequestHeader "Cache-Control", "no-cache, no-store"
    http.SetRequestHeader "Pragma", "no-cache"
    http.Send
    If Err.Number <> 0 Then
        Err.Clear
        On Error GoTo 0
        Exit Function
    End If

    httpStatus = CLng(http.Status)
    bodyText = CStr(http.responseText)
    hdrDate = CStr(http.getResponseHeader("Date"))
    On Error GoTo 0
    AmbilStatusOnline = True
End Function

Private Function ParseHttpDateWIB(ByVal hdr As String, ByRef outDate As Date) As Boolean
    Dim tok() As String
    Dim tParts() As String
    Dim dy As Long, mo As Long, yr As Long
    Dim hh As Long, mm As Long, ss As Long
    Dim dtUtc As Date, dtWib As Date
    ParseHttpDateWIB = False
    hdr = Trim$(hdr)
    If hdr = "" Then Exit Function

    tok = Split(hdr, " ")
    If UBound(tok) < 4 Then Exit Function

    dy = CLng(Val(tok(1)))
    Select Case UCase$(tok(2))
        Case "JAN": mo = 1
        Case "FEB": mo = 2
        Case "MAR": mo = 3
        Case "APR": mo = 4
        Case "MAY": mo = 5
        Case "JUN": mo = 6
        Case "JUL": mo = 7
        Case "AUG": mo = 8
        Case "SEP": mo = 9
        Case "OCT": mo = 10
        Case "NOV": mo = 11
        Case "DEC": mo = 12
        Case Else: Exit Function
    End Select
    yr = CLng(Val(tok(3)))
    If yr < 2020 Or yr > 2100 Or dy < 1 Or dy > 31 Then Exit Function

    tParts = Split(tok(4), ":")
    If UBound(tParts) >= 2 Then
        hh = CLng(Val(tParts(0)))
        mm = CLng(Val(tParts(1)))
        ss = CLng(Val(tParts(2)))
    End If

    On Error GoTo BadDate
    dtUtc = DateSerial(yr, mo, dy) + TimeSerial(hh, mm, ss)
    dtWib = DateAdd("h", 7, dtUtc)
    outDate = DateSerial(Year(dtWib), Month(dtWib), Day(dtWib))
    ParseHttpDateWIB = True
    Exit Function
BadDate:
    ParseHttpDateWIB = False
End Function

Private Function ParseIsoDate(ByVal s As String, ByRef outDate As Date) As Boolean
    Dim p() As String
    Dim yr As Long, mo As Long, dy As Long
    ParseIsoDate = False
    p = Split(s, "-")
    If UBound(p) <> 2 Then Exit Function
    yr = CLng(Val(p(0)))
    mo = CLng(Val(p(1)))
    dy = CLng(Val(p(2)))
    If yr < 2020 Or yr > 2100 Or mo < 1 Or mo > 12 Or dy < 1 Or dy > 31 Then Exit Function
    On Error GoTo BadIso
    outDate = DateSerial(yr, mo, dy)
    ParseIsoDate = True
    Exit Function
BadIso:
    ParseIsoDate = False
End Function

Private Function CekKunciWorkbook() As Boolean
    Dim p As Object
    CekKunciWorkbook = False
    On Error Resume Next
    Set p = ThisWorkbook.CustomDocumentProperties(PROP_LOCK)
    If Not p Is Nothing Then
        If CStr(p.Value) = "1" Then CekKunciWorkbook = True
    End If
    On Error GoTo 0
End Function

Private Sub KunciWorkbook()
    Dim p As Object
    On Error Resume Next
    Set p = ThisWorkbook.CustomDocumentProperties(PROP_LOCK)
    If p Is Nothing Then
        ThisWorkbook.CustomDocumentProperties.Add Name:=PROP_LOCK, LinkToContent:=False, Type:=4, Value:="1"
    Else
        p.Value = "1"
    End If
    On Error GoTo 0
End Sub

'==================================================
' FUNGSI BANTU
'==================================================
' File Sales yang sudah terbuka (berawalan AWALAN_NAMA_SALES atau bernama Sales.xlsx)
Private Function CariSalesTerbuka() As Workbook
    Dim wb As Workbook
    For Each wb In Workbooks
        If wb.Name <> ThisWorkbook.Name Then
            If UCase$(Left$(wb.Name, Len(AWALAN_NAMA_SALES))) = UCase$(AWALAN_NAMA_SALES) Or _
               UCase$(wb.Name) = "SALES.XLSX" Then
                Set CariSalesTerbuka = wb
                Exit Function
            End If
        End If
    Next wb
End Function

' File Sales paling baru di folder (berdasarkan waktu simpan/download).
' Kalau tidak ada yang berawalan AWALAN_NAMA_SALES, pakai Sales.xlsx bila ada.
Private Function CariFileSalesTerbaru(ByVal folder As String) As String
    Dim sep As String
    Dim nama As String, ext As String
    Dim terbaru As String
    Dim waktuTerbaru As Date, waktuFile As Date

    sep = Application.PathSeparator
    If Right$(folder, 1) = sep Then folder = Left$(folder, Len(folder) - 1)

    nama = Dir(folder & sep & AWALAN_NAMA_SALES & "*")
    Do While nama <> ""
        ext = LCase$(Right$(nama, 5))
        If ext = ".xlsx" Or ext = ".xlsm" Or Right$(ext, 4) = ".xls" Then
            waktuFile = FileDateTime(folder & sep & nama)
            If terbaru = "" Or waktuFile > waktuTerbaru Then
                terbaru = nama
                waktuTerbaru = waktuFile
            End If
        End If
        nama = Dir
    Loop

    If terbaru = "" Then
        If Dir(folder & sep & "Sales.xlsx") <> "" Then terbaru = "Sales.xlsx"
    End If

    If terbaru <> "" Then CariFileSalesTerbaru = folder & sep & terbaru
End Function

Private Sub TulisK(ByVal ws As Worksheet, ByVal baris As Long, ByVal nilai As Double)
    With ws.Cells(baris, "K")
        .NumberFormat = "General"
        ' ROUND Excel = pembulatan biasa (4,865 -> 4,87).
        ' Round milik VBA membulatkan ke genap (4,865 -> 4,86).
        .Value2 = Application.WorksheetFunction.Round(nilai, 2)
    End With
End Sub

Private Function CariBarisAwal(ByVal ws As Worksheet) As Long
    Dim r As Long
    CariBarisAwal = 0
    For r = 1 To 30
        If NormalisasiNama(ws.Cells(r, "B").Value) = "PRODUCT NAME" Then
            CariBarisAwal = r + 1
            Exit Function
        End If
    Next r
End Function

Private Sub Tambah(ByVal d As Object, ByVal kunci As String, ByVal nilai As Double)
    If d.Exists(kunci) Then
        d(kunci) = d(kunci) + nilai
    Else
        d(kunci) = nilai
    End If
End Sub

Private Function nilai(ByVal d As Object, ByVal kunci As String) As Double
    If d.Exists(kunci) Then nilai = d(kunci) Else nilai = 0
End Function

'--------------------------------------------------
' Baca qty tanpa tergantung pengaturan regional Windows.
' - Sel berisi angka: dipakai langsung
' - Sel berisi teks (mis. "7.385,00" atau "30,71"): dibersihkan lalu dibaca
'--------------------------------------------------
Private Function AmbilQty(ByVal v As Variant, ByRef hasil As Double) As Boolean
    Dim s As String
    Dim k As Long
    Dim ch As String
    Dim adaDigit As Boolean
    Dim jmlTitik As Long

    AmbilQty = False
    If IsError(v) Then Exit Function
    If IsEmpty(v) Then Exit Function

    Select Case VarType(v)
        Case vbDouble, vbInteger, vbLong, vbSingle, vbCurrency, vbDecimal
            hasil = CDbl(v)
            AmbilQty = True
            Exit Function
        Case vbString
            ' lanjut di bawah
        Case Else
            Exit Function
    End Select

    s = CStr(v)
    s = Replace(s, Chr(160), "")
    s = Replace(s, ChrW(8203), "")
    s = Replace(s, vbTab, "")
    s = Replace(s, vbCr, "")
    s = Replace(s, vbLf, "")
    s = Replace(s, " ", "")
    If s = "" Then Exit Function

    If InStr(s, ".") > 0 And InStr(s, ",") > 0 Then
        ' Pemisah yang paling kanan = desimal, yang lain = ribuan
        If InStrRev(s, ",") > InStrRev(s, ".") Then
            s = Replace(s, ".", "")
            s = Replace(s, ",", ".")
        Else
            s = Replace(s, ",", "")
        End If
    ElseIf InStr(s, ",") > 0 Then
        s = Replace(s, ",", ".")
    End If

    For k = 1 To Len(s)
        ch = Mid$(s, k, 1)
        If ch >= "0" And ch <= "9" Then
            adaDigit = True
        ElseIf ch = "." Then
            jmlTitik = jmlTitik + 1
            If jmlTitik > 1 Then Exit Function
        ElseIf ch = "-" And k = 1 Then
            ' minus di depan boleh
        Else
            Exit Function
        End If
    Next k

    If Not adaDigit Then Exit Function

    hasil = Val(s)   ' Val selalu membaca titik sebagai desimal
    AmbilQty = True
End Function


'==================================================
' FUNGSI NORMALISASI
'==================================================
Private Function NormalisasiNama(ByVal nilai As Variant) As String
    If IsError(nilai) Then nilai = ""
    Dim s As String
    s = UCase(Trim(CStr(nilai)))
    s = Replace(s, Chr(160), " ")
    s = Replace(s, ChrW(8203), "")
    s = Replace(s, vbTab, " ")
    s = Replace(s, vbCr, " ")
    s = Replace(s, vbLf, " ")
    Do While InStr(s, "  ") > 0
        s = Replace(s, "  ", " ")
    Loop
    NormalisasiNama = Trim(s)
End Function

Private Function NormalisasiUnit(ByVal nilai As Variant) As String
    If IsError(nilai) Then nilai = ""
    Dim s As String
    s = UCase(Trim(CStr(nilai)))
    s = Replace(s, Chr(160), "")
    s = Replace(s, ChrW(8203), "")
    s = Replace(s, vbTab, "")
    s = Replace(s, vbCr, "")
    s = Replace(s, vbLf, "")
    s = Replace(s, " ", "")
    s = Replace(s, ".", "")
    NormalisasiUnit = s
End Function

Private Function ApakahWIPKonversiPorsi(ByVal nama As String) As Boolean
    Select Case NormalisasiNama(nama)
        Case "WIP - BOLA KEJU", "WIP - CEKER", "WIP - LUMPIA AYAM", _
             "WIP - LUMPIA UDANG", "WIP - PAO AYAM", "WIP - SIOMAY", "WIP - UDANG KEJU"
            ApakahWIPKonversiPorsi = True
        Case Else
            ApakahWIPKonversiPorsi = False
    End Select
End Function


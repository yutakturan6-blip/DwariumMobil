package com.warveri.collector;

import android.app.Activity;
import android.os.Bundle;
import android.content.Intent;
import android.net.Uri;
import android.graphics.Color;
import android.view.Gravity;
import android.widget.*;
import java.io.*;
import java.util.*;
import java.util.zip.*;

public class MainActivity extends Activity {
  private final ArrayList<Uri> images = new ArrayList<>();
  private final ArrayList<String> labels = new ArrayList<>();
  private Spinner category;
  private TextView status;
  private static final int PICK = 1, SAVE = 2;
  public void onCreate(Bundle state) {
    super.onCreate(state);
    LinearLayout root = new LinearLayout(this); root.setOrientation(1);
    root.setPadding(32,40,32,24); root.setBackgroundColor(Color.rgb(7,15,28));
    TextView title = new TextView(this); title.setText("WAR VERİ TOPLAMA");
    title.setTextSize(25); title.setTextColor(Color.CYAN); root.addView(title);
    TextView info = new TextView(this); info.setTextColor(Color.WHITE);
    info.setText("1. Oyunda telefonun ekran görüntüsünü al.\n2. Kategoriyi seçip görüntüleri ekle.\n3. ZIP oluştur ve sohbetten gönder.\n\nGörüntüler sadece sen seçince dosyaya eklenir.");
    info.setTextSize(16); info.setPadding(0,24,0,20); root.addView(info);
    category = new Spinner(this);
    String[] options = {"Yaratık", "Saldırı", "Can az", "Portal", "Tamir", "Diğer"};
    ArrayAdapter<String> adapter = new ArrayAdapter<>(this, android.R.layout.simple_spinner_item, options);
    adapter.setDropDownViewResource(android.R.layout.simple_spinner_dropdown_item);
    category.setAdapter(adapter); root.addView(category);
    Button pick = new Button(this); pick.setText("EKRAN GÖRÜNTÜLERİ EKLE"); root.addView(pick);
    Button save = new Button(this); save.setText("ZIP OLUŞTUR"); root.addView(save);
    Button clear = new Button(this); clear.setText("LİSTEYİ TEMİZLE"); root.addView(clear);
    status = new TextView(this); status.setTextColor(Color.WHITE); status.setPadding(0,20,0,0); root.addView(status);
    setContentView(root); update();
    pick.setOnClickListener(v -> { Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT); i.addCategory(Intent.CATEGORY_OPENABLE); i.setType("image/*"); i.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true); i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION); startActivityForResult(i, PICK); });
    save.setOnClickListener(v -> { if (images.isEmpty()) { toast("Önce görüntü ekle"); return; } Intent i = new Intent(Intent.ACTION_CREATE_DOCUMENT); i.addCategory(Intent.CATEGORY_OPENABLE); i.setType("application/zip"); i.putExtra(Intent.EXTRA_TITLE,"WarUniverse_Veriler.zip"); startActivityForResult(i,SAVE); });
    clear.setOnClickListener(v -> { images.clear(); labels.clear(); update(); });
  }
  private void update() { status.setText("Eklenen görüntü: " + images.size()); }
  private void toast(String s) { Toast.makeText(this,s,Toast.LENGTH_LONG).show(); }
  private void add(Uri u) { if (u == null) return; try { getContentResolver().takePersistableUriPermission(u,Intent.FLAG_GRANT_READ_URI_PERMISSION); } catch (Exception ignored) {} images.add(u); labels.add(new String[]{"yaratik","saldiri","can_az","portal","tamir","diger"}[category.getSelectedItemPosition()]); }
  protected void onActivityResult(int request,int result,Intent data) {
    super.onActivityResult(request,result,data); if(result != RESULT_OK || data == null) return;
    if(request == PICK) { if(data.getClipData()!=null) { for(int i=0;i<data.getClipData().getItemCount();i++) add(data.getClipData().getItemAt(i).getUri()); } else add(data.getData()); update(); }
    if(request == SAVE && data.getData()!=null) {
      try (OutputStream out=getContentResolver().openOutputStream(data.getData()); ZipOutputStream zip=new ZipOutputStream(out)) {
        byte[] buffer=new byte[16384];
        for(int n=0;n<images.size();n++) {
          String type=getContentResolver().getType(images.get(n));
          String ext = "image/png".equals(type) ? ".png" : "image/webp".equals(type) ? ".webp" : ".jpg";
          zip.putNextEntry(new ZipEntry(labels.get(n)+"/goruntu_"+(n+1)+ext));
          try(InputStream in=getContentResolver().openInputStream(images.get(n))) { if(in==null) throw new IOException("Görüntü açılamadı"); int len; while((len=in.read(buffer))!=-1) zip.write(buffer,0,len); }
          zip.closeEntry();
        }
        toast("ZIP kaydedildi. Sohbete dosya olarak ekle.");
      } catch(Exception e) { toast("ZIP oluşturulamadı: "+e.getMessage()); }
    }
  }
}

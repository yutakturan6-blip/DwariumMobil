package com.dwariummobil.app;

import android.app.*;
import android.os.*;
import android.content.*;
import android.graphics.Color;
import android.view.*;
import android.webkit.*;
import android.widget.*;
import org.json.*;
import java.nio.charset.StandardCharsets;
import java.util.*;

public class MainActivity extends Activity {
  WebView web; TextView status; LinearLayout panel; Handler handler = new Handler(); String bridge; boolean running=false, busy=false; JSONArray ids=new JSONArray(), used=new JSONArray();
  @Override public void onCreate(Bundle b){ super.onCreate(b);
    try { java.io.InputStream in=getAssets().open("resource.js"); byte[] bytes=new byte[in.available()]; int n=0,k; while(n<bytes.length&&(k=in.read(bytes,n,bytes.length-n))>0)n+=k; in.close(); bridge=new String(bytes,StandardCharsets.UTF_8); } catch(Exception e){bridge="";}
    LinearLayout root=new LinearLayout(this);root.setOrientation(1); root.setBackgroundColor(Color.rgb(8,13,28));
    LinearLayout bar=new LinearLayout(this); bar.setPadding(8,6,8,6); Button menu=new Button(this);menu.setText("⛏ BOT");bar.addView(menu); status=new TextView(this);status.setTextColor(Color.WHITE);status.setPadding(12,12,2,0);status.setText("Oyuna giriş yap, avlanma alanını aç");bar.addView(status);root.addView(bar);
    panel=new LinearLayout(this);panel.setOrientation(1);panel.setPadding(8,4,8,4);root.addView(panel); menu.setOnClickListener(v->panel.setVisibility(panel.getVisibility()==View.VISIBLE?View.GONE:View.VISIBLE));
    LinearLayout buttons=new LinearLayout(this);panel.addView(buttons); Button scan=new Button(this);scan.setText("TARA VE KAYDET");buttons.addView(scan);Button start=new Button(this);start.setText("BAŞLAT");buttons.addView(start);Button stop=new Button(this);stop.setText("DURDUR");buttons.addView(stop);
    TextView note=new TextView(this);note.setTextColor(Color.LTGRAY);note.setText("Deneme: Tarama bu bölgedeki kaynak türlerini kaydeder. Doğrulama çıkarsa kendin tamamla.");panel.addView(note);
    web=new WebView(this);web.getSettings().setJavaScriptEnabled(true);web.getSettings().setDomStorageEnabled(true);web.getSettings().setDatabaseEnabled(true);web.getSettings().setUseWideViewPort(true);web.getSettings().setLoadWithOverviewMode(true);CookieManager.getInstance().setAcceptCookie(true);CookieManager.getInstance().setAcceptThirdPartyCookies(web,true); web.setWebViewClient(new WebViewClient(){ @Override public boolean shouldOverrideUrlLoading(WebView w,android.webkit.WebResourceRequest r){String host=r.getUrl().getHost();return host==null||!(host.equals("warofdragons.com")||host.endsWith(".warofdragons.com"));}});web.setWebChromeClient(new WebChromeClient());root.addView(web,new LinearLayout.LayoutParams(-1,0,1));setContentView(root);
    try {ids=new JSONArray(getPreferences(0).getString("ids","[]"));}catch(Exception ignored){}
    scan.setOnClickListener(v->scan());start.setOnClickListener(v->{if(ids.length()==0){status.setText("Önce Tara ve Kaydet");return;}running=true;used=new JSONArray(); status.setText("Deneme çalışıyor");tick();});stop.setOnClickListener(v->{running=false;status.setText("Durduruldu");});
    web.loadUrl("https://warofdragons.com/");
  }
  interface Done {void result(JSONObject x);}
  void runBridge(String op, JSONObject input,Done cb){if(bridge.isEmpty()){status.setText("Tarama kodu yüklenemedi");return;}String js="(function(){try{return JSON.stringify((function(){"+bridge+"}).apply(null,["+JSONObject.quote(op)+","+input.toString()+"]));}catch(e){return JSON.stringify({error:String(e)});}})()";web.evaluateJavascript(js,raw->{try{Object x=new JSONTokener(raw).nextValue();cb.result(new JSONObject(x.toString()));}catch(Exception e){try{cb.result(new JSONObject().put("error","Oyun ekranı okunamadı"));}catch(Exception ignored){}}});}
  void scan(){runBridge("listAll",new JSONObject(),x->{if(!x.optBoolean("ok")){status.setText(x.optString("error","Avlanma alanını aç"));return;}JSONArray rows=x.optJSONArray("rows");LinkedHashMap<String,String> found=new LinkedHashMap<>(); if(rows!=null)for(int i=0;i<rows.length();i++){JSONObject row=rows.optJSONObject(i);if(row==null)continue;String id=row.optString("artikulId","");if(!id.isEmpty())found.put(id,row.optString("name",id));}if(found.isEmpty()){status.setText("Kaynak bulunamadı; avlanma alanını aç");return;}String[] keys=found.keySet().toArray(new String[0]);String[] labels=new String[keys.length];boolean[] checked=new boolean[keys.length];for(int i=0;i<keys.length;i++){labels[i]=found.get(keys[i])+" • "+keys[i];checked[i]=true;}new AlertDialog.Builder(this).setTitle("Kaynakları seç").setMultiChoiceItems(labels,checked,(d,i,b)->checked[i]=b).setNegativeButton("İptal",null).setPositiveButton("Kaydet",(d,w)->{JSONArray chosen=new JSONArray();for(int i=0;i<keys.length;i++)if(checked[i])chosen.put(keys[i]);ids=chosen;getPreferences(0).edit().putString("ids",ids.toString()).apply();status.setText(ids.length()+" kaynak türü kaydedildi");}).show();});}
  void tick(){if(!running||busy)return;busy=true;runBridge("state",new JSONObject(),s->{if(!running){busy=false;return;}if(s.optBoolean("captcha")){running=false;busy=false;status.setText("Doğrulama: kendin tamamla, sonra başlat");return;}if(!s.optBoolean("ready")){busy=false;status.setText(s.optString("reason","Toplama sürüyor veya bekleniyor"));handler.postDelayed(this::tick,3000);return;}try{JSONObject p=new JSONObject();p.put("ids",ids);p.put("used",used);runBridge("start",p,r->{busy=false;if(r.optBoolean("ok")){used.put(r.optString("num"));status.setText("Toplanıyor: "+r.optString("name"));}else {status.setText("Seçili kaynak aranıyor");if(used.length()>0)used=new JSONArray();}if(running)handler.postDelayed(this::tick,5000);});}catch(Exception e){busy=false;running=false;status.setText("Hata: "+e.getMessage());}});}
  @Override public void onBackPressed(){if(web.canGoBack())web.goBack();else super.onBackPressed();}
}

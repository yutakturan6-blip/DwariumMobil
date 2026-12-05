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
  WebView web; FrameLayout webContainer; java.util.ArrayDeque<WebView> windows = new java.util.ArrayDeque<>(); TextView status; LinearLayout panel; Handler handler = new Handler(); String bridge, combatBridge; String defenseFight=""; int defenseStep=0, scanDirection=1; long lastDefenseHit=0, lastUsedReset=0; boolean running=false, busy=false; JSONArray ids=new JSONArray(), used=new JSONArray(), potionConfigs=new JSONArray(); int combatPotionPct=50, healthPotionPct=30; long lastPotionAt=0; boolean foodPending=false;
  @Override public void onCreate(Bundle b){ super.onCreate(b);
    NotificationManager nm=(NotificationManager)getSystemService(NOTIFICATION_SERVICE); nm.createNotificationChannel(new NotificationChannel("verification", "Doğrulama uyarıları", NotificationManager.IMPORTANCE_HIGH));
    try { java.io.InputStream in=getAssets().open("resource.js"); byte[] bytes=new byte[in.available()]; int n=0,k; while(n<bytes.length&&(k=in.read(bytes,n,bytes.length-n))>0)n+=k; in.close(); bridge=new String(bytes,StandardCharsets.UTF_8); } catch(Exception e){bridge="";}
    try { java.io.InputStream in=getAssets().open("combat.js"); byte[] bytes=new byte[in.available()]; int n=0,k; while(n<bytes.length&&(k=in.read(bytes,n,bytes.length-n))>0)n+=k; in.close(); combatBridge=new String(bytes,StandardCharsets.UTF_8); } catch(Exception e){combatBridge="";}
    LinearLayout root=new LinearLayout(this);root.setOrientation(1); root.setBackgroundColor(Color.rgb(8,13,28));
    LinearLayout bar=new LinearLayout(this); bar.setPadding(8,6,8,6); Button menu=new Button(this);menu.setText("⛏ BOT");bar.addView(menu); status=new TextView(this);status.setTextColor(Color.WHITE);status.setPadding(12,12,2,0);status.setText("Oyuna giriş yap, avlanma alanını aç");bar.addView(status);root.addView(bar);
    panel=new LinearLayout(this);panel.setOrientation(1);panel.setPadding(8,4,8,4);root.addView(panel); menu.setOnClickListener(v->panel.setVisibility(panel.getVisibility()==View.VISIBLE?View.GONE:View.VISIBLE));
    LinearLayout buttons=new LinearLayout(this);panel.addView(buttons); Button scan=new Button(this);scan.setText("TARA VE KAYDET");buttons.addView(scan);Button start=new Button(this);start.setText("BAŞLAT");buttons.addView(start);Button stop=new Button(this);stop.setText("DURDUR");buttons.addView(stop);
    Button potions=new Button(this);potions.setText("İKSİRLERİ TARA / KAYDET");panel.addView(potions); potions.setOnClickListener(v->scanPotions()); Button potionLimits=new Button(this);potionLimits.setText("İKSİR CAN YÜZDELERİ");panel.addView(potionLimits);potionLimits.setOnClickListener(v->editPotionLimits());
    Button diag=new Button(this);diag.setText("DÖVÜŞ KONTROL");panel.addView(diag);diag.setOnClickListener(v->runBridge("combat:diagnose",new JSONObject(),r->{StringBuilder msg=new StringBuilder();JSONArray rows=r.optJSONArray("gameFrames");msg.append("Oyun penceresi: ").append(r.optInt("frames")).append("\n");if(rows!=null)for(int i=0;i<rows.length();i++){JSONObject row=rows.optJSONObject(i);if(row!=null)msg.append(row.optString("path")).append(" | Dövüş verisi: ").append(row.optBoolean("battleModel")?"var":"yok").append(" | Kontrol: ").append(row.optBoolean("battleFound")?"var":"yok").append("\n");}new AlertDialog.Builder(this).setTitle("Dövüş kontrolü").setMessage(msg.toString()).setPositiveButton("Tamam",null).show();}));
    TextView note=new TextView(this);note.setTextColor(Color.LTGRAY);note.setText("Deneme: Tarama bu bölgedeki kaynak türlerini kaydeder. Doğrulama çıkarsa kendin tamamla.");panel.addView(note);
    webContainer = new FrameLayout(this); root.addView(webContainer,new LinearLayout.LayoutParams(-1,0,1));
    web = createWebView(); windows.push(web); webContainer.addView(web); setContentView(root);
    Button refresh=new Button(this);refresh.setText("YENİLE");bar.addView(refresh);refresh.setOnClickListener(v->web.reload());

    try {ids=new JSONArray(getPreferences(0).getString("ids","[]")); potionConfigs=new JSONArray(getPreferences(0).getString("potionConfigs","[]")); combatPotionPct=getPreferences(0).getInt("combatPotionPct",50); healthPotionPct=getPreferences(0).getInt("healthPotionPct",30);}catch(Exception ignored){}
    scan.setOnClickListener(v->scan());start.setOnClickListener(v->{if(ids.length()==0){status.setText("Önce Tara ve Kaydet");return;}running=true;used=new JSONArray();scanDirection=1;lastUsedReset=android.os.SystemClock.elapsedRealtime(); try {startForegroundService(new Intent(this,GatherService.class));} catch (RuntimeException e) {running=false;status.setText("Arka plan modu başlatılamadı");return;} status.setText("Deneme çalışıyor");tick();});stop.setOnClickListener(v->{running=false;stopService(new Intent(this,GatherService.class));status.setText("Durduruldu");});
    web.loadUrl("https://warofdragons.com/");
  }
  WebView createWebView() {
    WebView view = new WebView(this); WebSettings settings=view.getSettings();
    settings.setJavaScriptEnabled(true); settings.setDomStorageEnabled(true); settings.setDatabaseEnabled(true);
    settings.setUseWideViewPort(true); settings.setLoadWithOverviewMode(true);
    settings.setJavaScriptCanOpenWindowsAutomatically(true); settings.setSupportMultipleWindows(true);
    CookieManager.getInstance().setAcceptCookie(true); CookieManager.getInstance().setAcceptThirdPartyCookies(view,true);
    view.setWebViewClient(new WebViewClient(){
      @Override public boolean shouldOverrideUrlLoading(WebView w, WebResourceRequest req) {
        String scheme=req.getUrl().getScheme();
        if ("https".equalsIgnoreCase(scheme)) return false;
        if (req.isForMainFrame()) status.setText("Güvenli olmayan bağlantı engellendi");
        return true;
      }
      @Override public void onReceivedError(WebView w, WebResourceRequest req, WebResourceError error){if(req.isForMainFrame()) status.setText("Sayfa açılamadı: "+error.getDescription());}
      @Override public void onPageFinished(WebView w,String url){ CookieManager.getInstance().flush(); }
    });
    view.setWebChromeClient(new WebChromeClient(){
      @Override public boolean onCreateWindow(WebView origin,boolean dialog,boolean userGesture,Message resultMsg){
        WebView child=createWebView(); windows.push(child); web=child; webContainer.addView(child);
        WebView.WebViewTransport transport=(WebView.WebViewTransport)resultMsg.obj; transport.setWebView(child);resultMsg.sendToTarget();return true;
      }
      @Override public void onCloseWindow(WebView child){closeWindow(child);}
      @Override public boolean onJsAlert(WebView w,String url,String message,JsResult result){new AlertDialog.Builder(MainActivity.this).setMessage(message).setPositiveButton("Tamam",(d,i)->result.confirm()).setOnCancelListener(d->result.cancel()).show();return true;}
      @Override public boolean onJsConfirm(WebView w,String url,String message,JsResult result){new AlertDialog.Builder(MainActivity.this).setMessage(message).setPositiveButton("Tamam",(d,i)->result.confirm()).setNegativeButton("İptal",(d,i)->result.cancel()).setOnCancelListener(d->result.cancel()).show();return true;}
    });return view;
  }
  void closeWindow(WebView child){if(windows.size()<=1)return; if(!windows.remove(child))return; webContainer.removeView(child);child.destroy();web=windows.peek();}
  void notifyVerification(){
    Intent intent=new Intent(this,MainActivity.class);intent.setFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP|Intent.FLAG_ACTIVITY_SINGLE_TOP);
    PendingIntent pending=PendingIntent.getActivity(this,0,intent,PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);
    Notification notification=new Notification.Builder(this,"verification").setSmallIcon(android.R.drawable.ic_dialog_alert)
      .setContentTitle("Dwarium: Doğrulama çıktı")
      .setContentText("Kaynak toplama durdu. Doğrulamayı tamamlayıp yeniden başlat.")
      .setContentIntent(pending).setAutoCancel(true).build();
    try{((NotificationManager)getSystemService(NOTIFICATION_SERVICE)).notify(1001,notification);}catch(SecurityException e){status.setText("Bildirim izni kapalı; doğrulamayı tamamla");}
  }
  interface Done {void result(JSONObject x);}
  void runBridge(String op, JSONObject input,Done cb){boolean combat=op.startsWith("combat:"); if(combat)op=op.substring(7); String script=combat?combatBridge:bridge; if(script==null||script.isEmpty()){status.setText("Tarama kodu yüklenemedi");return;}String js="(function(){try{return JSON.stringify((function(){"+script+"}).apply(null,["+JSONObject.quote(op)+","+input.toString()+"]));}catch(e){return JSON.stringify({error:String(e)});}})()";web.evaluateJavascript(js,raw->{try{Object x=new JSONTokener(raw).nextValue();cb.result(new JSONObject(x.toString()));}catch(Exception e){try{cb.result(new JSONObject().put("error","Oyun ekranı okunamadı"));}catch(Exception ignored){}}});}
  void scan(){runBridge("listAll",new JSONObject(),x->{if(!x.optBoolean("ok")){status.setText(x.optString("error","Avlanma alanını aç"));return;}JSONArray rows=x.optJSONArray("rows");LinkedHashMap<String,String> found=new LinkedHashMap<>(); if(rows!=null)for(int i=0;i<rows.length();i++){JSONObject row=rows.optJSONObject(i);if(row==null)continue;String id=row.optString("artikulId","");if(!id.isEmpty())found.put(id,row.optString("name",id));}if(found.isEmpty()){status.setText("Kaynak bulunamadı; avlanma alanını aç");return;}String[] keys=found.keySet().toArray(new String[0]);String[] labels=new String[keys.length];boolean[] checked=new boolean[keys.length];for(int i=0;i<keys.length;i++){labels[i]=found.get(keys[i])+" • "+keys[i];checked[i]=true;}new AlertDialog.Builder(this).setTitle("Kaynakları seç").setMultiChoiceItems(labels,checked,(d,i,b)->checked[i]=b).setNegativeButton("İptal",null).setPositiveButton("Kaydet",(d,w)->{JSONArray chosen=new JSONArray();for(int i=0;i<keys.length;i++)if(checked[i])chosen.put(keys[i]);ids=chosen;getPreferences(0).edit().putString("ids",ids.toString()).apply();status.setText(ids.length()+" kaynak türü kaydedildi");}).show();});}
  void editPotionLimits(){LinearLayout box=new LinearLayout(this);box.setOrientation(1);box.setPadding(24,8,24,8);EditText combat=new EditText(this);combat.setInputType(2);combat.setHint("Güç / Vampir / Kan eşiği (%)");combat.setText(String.valueOf(combatPotionPct));EditText health=new EditText(this);health.setInputType(2);health.setHint("Can iksiri eşiği (%)");health.setText(String.valueOf(healthPotionPct));box.addView(combat);box.addView(health);new AlertDialog.Builder(this).setTitle("İksir kullanım yüzdeleri").setView(box).setPositiveButton("Kaydet",(d,w)->{try{int a=Integer.parseInt(combat.getText().toString()),b=Integer.parseInt(health.getText().toString());if(a<1||a>100||b<1||b>100)throw new Exception();combatPotionPct=a;healthPotionPct=b;getPreferences(0).edit().putInt("combatPotionPct",a).putInt("healthPotionPct",b).apply();status.setText("İksir eşikleri kaydedildi");}catch(Exception e){status.setText("Yüzdeler 1–100 arasında olmalı");}}).setNegativeButton("İptal",null).show();}
  void scanPotions(){runBridge("combat:state",new JSONObject(),game->{JSONArray rows=game.optJSONArray("slots");if(rows==null||rows.length()==0){status.setText("İksir taraması için oyunda çanta/savaş ekranını aç");return;}ArrayList<JSONObject> items=new ArrayList<>();ArrayList<String> labels=new ArrayList<>();for(int i=0;i<rows.length();i++){JSONObject row=rows.optJSONObject(i);if(row==null)continue;int count=row.optInt("count");if(count<=0)continue;String title=row.optString("title");if(title.isEmpty())title="İsimsiz eşya";items.add(row);labels.add(title+" • x"+count+" • yuva "+row.optString("slot"));}if(items.isEmpty()){status.setText("Çantada kayıt edilecek eşya bulunamadı");return;}new AlertDialog.Builder(this).setTitle("İksiri seçip türünü belirle").setItems(labels.toArray(new String[0]),(d,which)->{JSONObject row=items.get(which);String[] types={"Güç / Vampir / Kan (ortak eşik)","Can iksiri (ayrı eşik)","İksir değil / kaldır"};new AlertDialog.Builder(this).setTitle(row.optString("title")).setItems(types,(dialog,choice)->{String id=row.optString("id");for(int j=potionConfigs.length()-1;j>=0;j--)if(id.equals(potionConfigs.optJSONObject(j)==null?"":potionConfigs.optJSONObject(j).optString("id")))potionConfigs.remove(j);if(choice<2){try{potionConfigs.put(new JSONObject().put("id",id).put("slot",row.optInt("slot")).put("title",row.optString("title")).put("type",choice==0?"combat":"health"));}catch(Exception ignored){}}getPreferences(0).edit().putString("potionConfigs",potionConfigs.toString()).apply();status.setText(choice<2?"İksir kaydedildi: "+row.optString("title"):"İksir kaydı kaldırıldı");scanPotions();}).show();}).setNegativeButton("Kapat",null).show();});}
  boolean tryPotion(JSONObject game,JSONObject battle){if(!battle.optBoolean("own")||battle.optBoolean("ended")||battle.optBoolean("blocked"))return false;long now=android.os.SystemClock.elapsedRealtime();if(now-lastPotionAt<2500)return false;int hp=battle.optInt("hp"),max=battle.optInt("maxHp");if(max<=0)return false;int pct=(int)Math.floor(100.0*hp/max);JSONArray slots=game.optJSONArray("slots");if(slots==null)return false;for(int i=0;i<potionConfigs.length();i++){JSONObject cfg=potionConfigs.optJSONObject(i);if(cfg==null)continue;String type=cfg.optString("type"),id=cfg.optString("id");int threshold=type.equals("health")?healthPotionPct:combatPotionPct;if(pct>threshold)continue;JSONObject slot=null;for(int j=0;j<slots.length();j++){JSONObject candidate=slots.optJSONObject(j);if(candidate!=null&&id.equals(candidate.optString("id"))&&candidate.optInt("count")>0&&candidate.optBoolean("ready")){slot=candidate;break;}}if(slot==null)continue;try{JSONObject args=new JSONObject().put("fight",battle.optString("id")).put("itemId",id).put("slot",slot.optInt("slot"));runBridge("combat:potion",args,result->{busy=false;if(result.optBoolean("ok")){lastPotionAt=android.os.SystemClock.elapsedRealtime();status.setText((type.equals("health")?"Can":"Güç/Vampir/Kan")+" iksiri kullanıldı (%"+pct+")");}else status.setText(result.optString("reason",result.optString("error","İksir bekleniyor")));if(running)handler.postDelayed(this::tick,1000);});}catch(Exception ignored){busy=false;handler.postDelayed(this::tick,1500);}return true;}return false;}
  void tick(){if(!running||busy)return;busy=true;runBridge("combat:state",new JSONObject(),game->{
    if(!running){busy=false;return;}
    if(game.has("error")){busy=false;status.setText("Savunma kontrolü yapılamadı; bekleniyor");handler.postDelayed(this::tick,3000);return;}
    JSONObject battle=game.optJSONObject("battle");
    if(battle==null){
      if(foodPending){runBridge("combat:rightUse",new JSONObject(),food->{if(food.optBoolean("ok")){foodPending=false;status.setText(food.optBoolean("skipped")?"Yemek bulunamadı; devam ediliyor":"Savaş sonrası yemek kullanıldı");}busy=false;if(running)handler.postDelayed(this::tick,food.optBoolean("ok")?500:1000);});return;}
      if("battle".equals(game.optString("scene"))){busy=false;status.setText("Dövüş ekranı bulundu; savunma hazırlanıyor");handler.postDelayed(this::tick,1500);return;}
      defenseFight="";busy=false;gatherTick();return;}
    if(game.optBoolean("captcha")){running=false;busy=false;stopService(new Intent(this,GatherService.class));status.setText("Doğrulama: kendin tamamla, sonra başlat");notifyVerification();return;}
    if(!battle.optBoolean("own")){busy=false;status.setText("Savaş izleniyor; otomatik vuruş yok");handler.postDelayed(this::tick,1500);return;}
    if(battle.optBoolean("dead")){running=false;busy=false;stopService(new Intent(this,GatherService.class));status.setText("Savaşta yenildin; bot durdu");return;}
    if(battle.optBoolean("ended")){runBridge("combat:return",new JSONObject(),r->{if(r.optBoolean("ok")){foodPending=true;busy=false;if(running){status.setText("Savaş bitti; yemek kontrol ediliyor");handler.postDelayed(this::tick,700);}}else{busy=false;if(running){status.setText("Savaş bitti; avlanma alanı bekleniyor");handler.postDelayed(this::tick,2000);}}});return;}
    String id=battle.optString("id");if(!id.equals(defenseFight)){defenseFight=id;defenseStep=0;lastDefenseHit=0;}
    if(tryPotion(game,battle))return;
    if(battle.optBoolean("blocked")||!battle.optBoolean("ready")||android.os.SystemClock.elapsedRealtime()-lastDefenseHit<1200){busy=false;status.setText("Savunma: vuruş bekleniyor");handler.postDelayed(this::tick,800);return;}
    if(battle.optBoolean("mageMode")){try{JSONObject p=new JSONObject().put("fight",id).put("enabled",false);runBridge("combat:magicMode",p,r->{busy=false;if(running)handler.postDelayed(this::tick,1000);});}catch(Exception e){busy=false;handler.postDelayed(this::tick,2000);}return;}
    try{int direction=defenseStep%3+1;JSONObject p=new JSONObject().put("fight",id).put("direction",direction);runBridge("combat:attack",p,r->{busy=false;if(!running)return;if(r.optBoolean("ok")){lastDefenseHit=android.os.SystemClock.elapsedRealtime();defenseStep=(defenseStep+1)%3;status.setText("Savunma: "+(direction==1?"Üst":direction==2?"Orta":"Alt")+" vuruş");}else status.setText(r.optString("reason","Savunma: vuruş bekleniyor"));handler.postDelayed(this::tick,1000);});}catch(Exception e){busy=false;handler.postDelayed(this::tick,2000);}
  });}
  void gatherTick(){if(!running||busy)return;busy=true;runBridge("state",new JSONObject(),s->{if(!running){busy=false;return;}if(s.optBoolean("captcha")){running=false;busy=false;stopService(new Intent(this,GatherService.class));status.setText("Doğrulama: kendin tamamla, sonra başlat");notifyVerification();return;}if(s.optBoolean("finished")){runBridge("closeFailure",new JSONObject(),r->{busy=false;if(!running)return;if(r.optBoolean("ok"))status.setText("Toplama penceresi kapatıldı; devam ediliyor");else status.setText("Toplama penceresi bekleniyor");handler.postDelayed(this::tick,1500);});return;}if(!s.optBoolean("ready")){busy=false;status.setText(s.optString("reason","Toplama sürüyor veya bekleniyor"));handler.postDelayed(this::tick,3000);return;}try{JSONObject p=new JSONObject();p.put("ids",ids);p.put("used",used);runBridge("start",p,r->{busy=false;if(r.optBoolean("ok")){used.put(r.optString("num"));status.setText("Toplanıyor: "+r.optString("name"));if(running)handler.postDelayed(this::tick,3000);}
      else if(running){busy=true;try{JSONObject args=new JSONObject().put("xDirection",scanDirection);runBridge("scan",args,move->{busy=false;if(!running)return;scanDirection=move.optInt("xDirection",scanDirection);long now=android.os.SystemClock.elapsedRealtime();if((move.optBoolean("wrapped")||move.optBoolean("stationary"))&&now-lastUsedReset>=30000){used=new JSONArray();lastUsedReset=now;}status.setText(move.optBoolean("moved")?"Harita taranıyor; kaynak aranıyor":"Kaynak bekleniyor");handler.postDelayed(this::tick,move.optBoolean("moved")?1500:3000);});}catch(Exception e){busy=false;handler.postDelayed(this::tick,3000);}}});}catch(Exception e){busy=false;running=false;stopService(new Intent(this,GatherService.class));status.setText("Hata: "+e.getMessage());}});}
  @Override protected void onDestroy(){running=false;handler.removeCallbacksAndMessages(null);stopService(new Intent(this,GatherService.class));super.onDestroy();}
  @Override public void onBackPressed(){if(web.canGoBack())web.goBack();else if(windows.size()>1)closeWindow(web);else super.onBackPressed();}
}

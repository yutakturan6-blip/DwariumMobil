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
  WebView web; FrameLayout webContainer; java.util.ArrayDeque<WebView> windows = new java.util.ArrayDeque<>(); TextView status; LinearLayout panel, attackPanel; Handler handler = new Handler(); String bridge, combatBridge; String defenseFight=""; int defenseStep=0, scanDirection=1; long lastDefenseHit=0, lastUsedReset=0; boolean running=false, busy=false; JSONArray ids=new JSONArray(), used=new JSONArray(); boolean attackRunning=false, attackScanning=false, attackBusy=false; JSONArray attackTargets=new JSONArray(); java.util.LinkedHashMap<String,JSONObject> attackFound=new java.util.LinkedHashMap<>(); java.util.HashSet<String> attackUsed=new java.util.HashSet<>(); int attackScanSteps=0, attackScanDirection=1, attackKillLimit=0, attackKills=0; String attackFight=""; long lastAttackHit=0; JSONArray attackPotions=new JSONArray(); int powerPotionPct=40, healthPotionPct=25;
  @Override public void onCreate(Bundle b){ super.onCreate(b); powerPotionPct=Math.max(10,Math.min(95,getPreferences(0).getInt("powerPotionPct",40)));healthPotionPct=Math.max(10,Math.min(95,getPreferences(0).getInt("healthPotionPct",25)));
    NotificationManager nm=(NotificationManager)getSystemService(NOTIFICATION_SERVICE); nm.createNotificationChannel(new NotificationChannel("verification", "Doğrulama uyarıları", NotificationManager.IMPORTANCE_HIGH));
    try { java.io.InputStream in=getAssets().open("resource.js"); byte[] bytes=new byte[in.available()]; int n=0,k; while(n<bytes.length&&(k=in.read(bytes,n,bytes.length-n))>0)n+=k; in.close(); bridge=new String(bytes,StandardCharsets.UTF_8); } catch(Exception e){bridge="";}
    try { java.io.InputStream in=getAssets().open("combat.js"); byte[] bytes=new byte[in.available()]; int n=0,k; while(n<bytes.length&&(k=in.read(bytes,n,bytes.length-n))>0)n+=k; in.close(); combatBridge=new String(bytes,StandardCharsets.UTF_8); } catch(Exception e){combatBridge="";}
    LinearLayout root=new LinearLayout(this);root.setOrientation(1); root.setBackgroundColor(Color.rgb(8,13,28));
    LinearLayout bar=new LinearLayout(this); bar.setPadding(8,6,8,6); Button menu=new Button(this);menu.setText("⛏ BOT");bar.addView(menu); status=new TextView(this);status.setTextColor(Color.WHITE);status.setPadding(12,12,2,0);status.setText("Oyuna giriş yap, avlanma alanını aç");bar.addView(status);root.addView(bar);
    panel=new LinearLayout(this);panel.setOrientation(1);panel.setPadding(8,4,8,4);root.addView(panel);
    LinearLayout tabs=new LinearLayout(this);panel.addView(tabs);
    LinearLayout resourcePanel=new LinearLayout(this);resourcePanel.setOrientation(1);
    attackPanel=new LinearLayout(this);attackPanel.setOrientation(1);attackPanel.setPadding(8,8,8,8);attackPanel.setBackgroundColor(Color.rgb(20,29,48));attackPanel.setVisibility(View.GONE);
    Button resourceTab=new Button(this);resourceTab.setText("⛏ KAYNAK BOTU");tabs.addView(resourceTab,new LinearLayout.LayoutParams(0,-2,1));
    Button attackTab=new Button(this);attackTab.setText("⚔ SALDIRI BOTU");tabs.addView(attackTab,new LinearLayout.LayoutParams(0,-2,1));
    panel.addView(resourcePanel);panel.addView(attackPanel);
    resourceTab.setOnClickListener(v->{resourcePanel.setVisibility(View.VISIBLE);attackPanel.setVisibility(View.GONE);});
    attackTab.setOnClickListener(v->{resourcePanel.setVisibility(View.GONE);attackPanel.setVisibility(View.VISIBLE);});
    menu.setOnClickListener(v->panel.setVisibility(panel.getVisibility()==View.VISIBLE?View.GONE:View.VISIBLE));
    LinearLayout buttons=new LinearLayout(this);resourcePanel.addView(buttons); Button scan=new Button(this);scan.setText("TARA VE KAYDET");buttons.addView(scan);Button start=new Button(this);start.setText("BAŞLAT");buttons.addView(start);Button stop=new Button(this);stop.setText("DURDUR");buttons.addView(stop);
    Button diag=new Button(this);diag.setText("DÖVÜŞ KONTROL");resourcePanel.addView(diag);diag.setOnClickListener(v->runBridge("combat:diagnose",new JSONObject(),r->{StringBuilder msg=new StringBuilder();JSONArray rows=r.optJSONArray("gameFrames");msg.append("Oyun penceresi: ").append(r.optInt("frames")).append("\n");if(rows!=null)for(int i=0;i<rows.length();i++){JSONObject row=rows.optJSONObject(i);if(row!=null)msg.append(row.optString("path")).append(" | Dövüş verisi: ").append(row.optBoolean("battleModel")?"var":"yok").append(" | Kontrol: ").append(row.optBoolean("battleFound")?"var":"yok").append("\n");}new AlertDialog.Builder(this).setTitle("Dövüş kontrolü").setMessage(msg.toString()).setPositiveButton("Tamam",null).show();}));
    TextView note=new TextView(this);note.setTextColor(Color.LTGRAY);note.setText("Deneme: Tarama bu bölgedeki kaynak türlerini kaydeder. Doğrulama çıkarsa kendin tamamla.");resourcePanel.addView(note);
    TextView attackTitle=new TextView(this);attackTitle.setTextColor(Color.WHITE);attackTitle.setText("SALDIRI BOTU • Tara / seç / kaydet / saldır");attackPanel.addView(attackTitle);
    EditText killCount=new EditText(this);killCount.setSingleLine(true);killCount.setInputType(android.text.InputType.TYPE_CLASS_NUMBER);killCount.setHint("Kesim sayısı (0 = sınırsız, en fazla 2000)");killCount.setText(getPreferences(0).getString("attackKillLimit","0"));attackPanel.addView(killCount);
    LinearLayout attackButtons=new LinearLayout(this);attackPanel.addView(attackButtons);
    Button attackScan=new Button(this);attackScan.setText("TARA");attackButtons.addView(attackScan,new LinearLayout.LayoutParams(0,-2,1));
    Button attackSave=new Button(this);attackSave.setText("KAYDET");attackButtons.addView(attackSave,new LinearLayout.LayoutParams(0,-2,1));
    Button attackStart=new Button(this);attackStart.setText("SALDIR");attackButtons.addView(attackStart,new LinearLayout.LayoutParams(0,-2,1));
    Button attackStop=new Button(this);attackStop.setText("DURDUR");attackButtons.addView(attackStop,new LinearLayout.LayoutParams(0,-2,1));
    TextView attackInfo=new TextView(this);attackInfo.setTextColor(Color.LTGRAY);attackInfo.setText("Henüz hedef taranmadı.");attackPanel.addView(attackInfo);
     Button potionScanButton=new Button(this);potionScanButton.setText("ÇANTAYI TARA • İKSİRLERİ KAYDET");attackPanel.addView(potionScanButton);potionScanButton.setOnClickListener(v->scanAttackPotions());
     TextView powerPotionLabel=new TextView(this);powerPotionLabel.setTextColor(Color.WHITE);attackPanel.addView(powerPotionLabel);
     SeekBar powerPotionBar=new SeekBar(this);powerPotionBar.setMax(85);powerPotionBar.setProgress(powerPotionPct-10);attackPanel.addView(powerPotionBar);
     TextView healthPotionLabel=new TextView(this);healthPotionLabel.setTextColor(Color.WHITE);attackPanel.addView(healthPotionLabel);
     SeekBar healthPotionBar=new SeekBar(this);healthPotionBar.setMax(85);healthPotionBar.setProgress(healthPotionPct-10);attackPanel.addView(healthPotionBar);
     Runnable refreshPotionLabels=()->{powerPotionLabel.setText("Güç / Vampir / Kan / Dev: %"+powerPotionPct+" can altında");healthPotionLabel.setText("Can / Hayat iksiri: %"+healthPotionPct+" can altında");};refreshPotionLabels.run();
     powerPotionBar.setOnSeekBarChangeListener(new SeekBar.OnSeekBarChangeListener(){public void onProgressChanged(SeekBar b,int p,boolean u){powerPotionPct=p+10;refreshPotionLabels.run();if(u)getPreferences(0).edit().putInt("powerPotionPct",powerPotionPct).apply();}public void onStartTrackingTouch(SeekBar b){}public void onStopTrackingTouch(SeekBar b){}});
     healthPotionBar.setOnSeekBarChangeListener(new SeekBar.OnSeekBarChangeListener(){public void onProgressChanged(SeekBar b,int p,boolean u){healthPotionPct=p+10;refreshPotionLabels.run();if(u)getPreferences(0).edit().putInt("healthPotionPct",healthPotionPct).apply();}public void onStartTrackingTouch(SeekBar b){}public void onStopTrackingTouch(SeekBar b){}});
    attackScan.setOnClickListener(v->{if(attackRunning){status.setText("Önce saldırıyı durdur");return;}attackFound.clear();attackScanSteps=0;attackScanDirection=1;attackScanning=true;attackInfo.setText("Harita taranıyor...");status.setText("Yaratıklar taranıyor");attackScanTick(attackInfo);});
    attackSave.setOnClickListener(v->{if(attackTargets.length()==0){status.setText("Önce TARA ile yaratıkları bul");return;}showAttackTargets(attackInfo);});
    attackStart.setOnClickListener(v->{int n=0;try{n=Integer.parseInt(killCount.getText().toString().trim());}catch(Exception ignored){}if(n<0||n>2000){status.setText("Kesim sayısı 0–2000 arasında olmalı");return;}if(attackTargets.length()==0){status.setText("Önce yaratıkları tara ve kaydet");return;}attackKillLimit=n;getPreferences(0).edit().putString("attackKillLimit",String.valueOf(n)).apply();attackKills=0;attackUsed.clear();attackFight="";attackScanDirection=1;attackRunning=true;try{startForegroundService(new Intent(this,AttackService.class));}catch(RuntimeException e){attackRunning=false;status.setText("Saldırı arka planı başlatılamadı");return;}status.setText(n==0?"Saldırı başladı • sınırsız":"Saldırı başladı • hedef: "+n);attackTick();});
    attackStop.setOnClickListener(v->{attackRunning=false;attackBusy=false;stopService(new Intent(this,AttackService.class));status.setText("Saldırı botu durduruldu");});

    webContainer = new FrameLayout(this); root.addView(webContainer,new LinearLayout.LayoutParams(-1,0,1));
    web = createWebView(); windows.push(web); webContainer.addView(web); setContentView(root);
    Button refresh=new Button(this);refresh.setText("YENİLE");bar.addView(refresh);refresh.setOnClickListener(v->web.reload());

    try {ids=new JSONArray(getPreferences(0).getString("ids","[]"));}catch(Exception ignored){} try {attackTargets=new JSONArray(getPreferences(0).getString("attackTargets","[]"));}catch(Exception ignored){} try {attackPotions=new JSONArray(getPreferences(0).getString("attackPotions","[]"));}catch(Exception ignored){} powerPotionPct=Math.max(10,Math.min(95,getPreferences(0).getInt("powerPotionPct",40)));healthPotionPct=Math.max(10,Math.min(95,getPreferences(0).getInt("healthPotionPct",25)));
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

  void attackScanTick(TextView info){
    if(!attackScanning)return;
    if(attackScanSteps>=400){attackScanning=false;showAttackTargets(info);return;}
    runBridge("combat:listAll",new JSONObject(),rows->{
      if(!attackScanning)return;
      JSONArray list=rows.optJSONArray("rows");
      if(list!=null)for(int i=0;i<list.length();i++){
        JSONObject row=list.optJSONObject(i);if(row==null||row.optBoolean("hidden")||row.optBoolean("busy"))continue;
        String name=row.optString("name","").trim();if(name.isEmpty())continue;
        String key=row.optString("artikulId")+"|"+name+"|"+row.optInt("level")+"|"+row.optString("sk");
        try{attackFound.putIfAbsent(key,new JSONObject(row.toString()));}catch(Exception ignored){}
      }
      try{JSONObject p=new JSONObject().put("xDirection",attackScanDirection);runBridge("combat:scan",p,move->{
        if(!attackScanning)return;attackScanSteps++;attackScanDirection=move.optInt("xDirection",attackScanDirection);
        if(move.optBoolean("wrapped")||move.optBoolean("stationary")){attackScanning=false;try{runBridge("combat:scanReset",new JSONObject(),r->showAttackTargets(info));}catch(Exception e){showAttackTargets(info);}return;}
        info.setText("Harita taranıyor... bulunan tür: "+attackFound.size());handler.postDelayed(()->attackScanTick(info),450);
      });}catch(Exception e){attackScanning=false;status.setText("Tarama hatası: "+e.getMessage());}
    });
  }
  void showAttackTargets(TextView info){
    if(attackFound.isEmpty()){info.setText("Yaratık bulunamadı. Avlanma haritasını açıp tekrar tara.");status.setText("Yaratık bulunamadı");return;}
    java.util.ArrayList<String> keys=new java.util.ArrayList<>(attackFound.keySet());
    String[] labels=new String[keys.size()];boolean[] checked=new boolean[keys.size()];
    java.util.HashSet<String> old=new java.util.HashSet<>();for(int i=0;i<attackTargets.length();i++){JSONObject t=attackTargets.optJSONObject(i);if(t!=null)old.add(t.optString("speciesKey"));}
    for(int i=0;i<keys.size();i++){JSONObject r=attackFound.get(keys.get(i));labels[i]=r.optString("name")+" • Seviye "+r.optInt("level");checked[i]=old.contains(keys.get(i));}
    new AlertDialog.Builder(this).setTitle("Saldırılacak yaratıkları işaretle").setMultiChoiceItems(labels,checked,(d,i,b)->checked[i]=b).setNegativeButton("İptal",null).setPositiveButton("Seçimi kaydet",(d,w)->{
      JSONArray chosen=new JSONArray();for(int i=0;i<keys.size();i++)if(checked[i]){JSONObject r=attackFound.get(keys.get(i));try{JSONObject t=new JSONObject().put("speciesKey",keys.get(i)).put("name",r.optString("name")).put("level",r.optInt("level")).put("sk",r.optString("sk")).put("artikulId",r.optString("artikulId"));chosen.put(t);}catch(Exception ignored){}}
      attackTargets=chosen;getPreferences(0).edit().putString("attackTargets",attackTargets.toString()).apply();info.setText(attackTargets.length()+" yaratık türü kaydedildi.");status.setText(attackTargets.length()+" saldırı hedefi kaydedildi");
    }).show();
  }
  JSONObject attackTargetFor(JSONObject row){
    for(int i=0;i<attackTargets.length();i++){JSONObject t=attackTargets.optJSONObject(i);if(t==null)continue;
      if(!t.optString("name").equalsIgnoreCase(row.optString("name"))||t.optInt("level")!=row.optInt("level"))continue;
      String sk=t.optString("sk");if(!sk.isEmpty()&&!row.optString("sk").isEmpty()&&!sk.equals(row.optString("sk")))continue;
      if(sk.isEmpty()&&!t.optString("artikulId").equals(row.optString("artikulId")))continue;
      return t;
    }return null;
  }

  void scanAttackPotions(){
    status.setText("Çanta taranıyor...");
    runBridge("combat:potionScan",new JSONObject(),result->{
      JSONArray found=result.optJSONArray("items");
      if(found==null||found.length()==0){JSONObject d=result.optJSONObject("diagnostics");status.setText("İksir taraması: eşleşme yok • çerçeve: "+(d==null?"?":d.optInt("frames"))+" • resim: "+(d==null?"?":d.optInt("images"))+" • aday: "+(d==null?"?":d.optInt("candidates"))+" • oyun sekmesi açıkken tekrar dene.");return;}
      java.util.ArrayList<JSONObject> rows=new java.util.ArrayList<>();
      java.util.ArrayList<String> labels=new java.util.ArrayList<>();
      java.util.HashSet<String> saved=new java.util.HashSet<>();
      for(int i=0;i<attackPotions.length();i++){JSONObject old=attackPotions.optJSONObject(i);if(old!=null)saved.add(old.optString("id"));}
      boolean[] checked=new boolean[found.length()];
      for(int i=0;i<found.length();i++){
        JSONObject row=found.optJSONObject(i);if(row==null)continue;
        rows.add(row);String kind=row.optString("kind");
        String label=kind.equals("health")?"Can/Hayat":kind.equals("power")?"Güç":kind.equals("vampire")?"Vampir":kind.equals("blood")?"Kan":"Dev";
        labels.add(label+" • "+row.optString("title",row.optString("id"))+" • x"+row.optInt("count"));
        checked[i]=saved.contains(row.optString("id"));
      }
      new AlertDialog.Builder(this).setTitle("Bulunan iksirleri seç").setMultiChoiceItems(labels.toArray(new String[0]),checked,(dialog,index,isChecked)->checked[index]=isChecked)
        .setNegativeButton("İptal",null).setPositiveButton("İKSİRLERİ KAYDET",(dialog,which)->{
          JSONArray chosen=new JSONArray();for(int i=0;i<rows.size();i++)if(checked[i])chosen.put(rows.get(i));
          attackPotions=chosen;getPreferences(0).edit().putString("attackPotions",attackPotions.toString()).apply();
          status.setText(attackPotions.length()+" iksir kaydedildi. Otomatik kullanım için iksirler sol savaş yuvasında bulunmalı.");
        }).show();
    });
  }
  void attackAfterFight(boolean continueHunting,int attempt){
    if(!attackRunning&&continueHunting)return;
    runBridge("combat:rightUse",new JSONObject(),food->{
      if(food.optBoolean("wait")&&attempt<8){handler.postDelayed(()->attackAfterFight(continueHunting,attempt+1),450);return;}
      if(food.optBoolean("ok")&&!food.optBoolean("skipped"))status.setText("Dövüş sonrası yemek kullanıldı: "+food.optString("title","Yemek"));
      if(!continueHunting){attackRunning=false;attackBusy=false;stopService(new Intent(this,AttackService.class));status.setText("Kesim tamamlandı: "+attackKills+" • yemek kontrol edildi");return;}
      handler.postDelayed(()->runBridge("combat:return",new JSONObject(),r->{attackBusy=false;status.setText("Dövüş bitti • "+attackKills+(attackKillLimit==0?" / sınırsız":" / "+attackKillLimit));handler.postDelayed(this::attackTick,1400);}),food.optBoolean("ok")&&!food.optBoolean("skipped")?800:250);
    });
  }
  boolean attackPotionTick(JSONObject game,JSONObject battleState){
    if(attackPotions.length()==0)return false;
    double hp=battleState.optDouble("hp",-1),max=battleState.optDouble("maxHp",0);
    if(hp<0||max<=0)return false;
    double percent=hp*100.0/max;
    JSONArray slots=game.optJSONArray("slots");if(slots==null)return false;
    String[] priority={"health","power","vampire","blood","giant"};
    for(String kind:priority){
      int threshold=kind.equals("health")?healthPotionPct:powerPotionPct;
      if(percent>threshold)continue;
      for(int i=0;i<attackPotions.length();i++){
        JSONObject potion=attackPotions.optJSONObject(i);if(potion==null||!kind.equals(potion.optString("kind")))continue;
        String id=potion.optString("id");JSONObject slot=null;
        for(int j=0;j<slots.length();j++){JSONObject candidate=slots.optJSONObject(j);if(candidate!=null&&id.equals(candidate.optString("id"))&&candidate.optInt("count")>0){slot=candidate;break;}}
        if(slot==null||!slot.optBoolean("ready"))continue;
        try{
          JSONObject args=new JSONObject().put("fight",battleState.optString("id")).put("itemId",id).put("kind",kind);
          if(kind.equals("giant"))args.put("giantMode",battleState.optInt("enemyCount")>=2?"multi":"single");
          status.setText("İksir kullanılıyor: "+potion.optString("title",kind)+" • can %"+Math.round(percent));
          runBridge("combat:potion",args,result->{attackBusy=false;if(result.optBoolean("ok"))status.setText("İksir kullanıldı: "+potion.optString("title",kind));else if(result.has("error"))status.setText(result.optString("error"));handler.postDelayed(this::attackTick,650);});
          return true;
        }catch(Exception ignored){}
      }
    }
    return false;
  }
  void attackTick(){
    if(!attackRunning||attackBusy)return;attackBusy=true;
    runBridge("combat:state",new JSONObject(),game->{
      if(!attackRunning){attackBusy=false;return;}
      if(game.has("error")){attackBusy=false;status.setText("Saldırı durumu okunamadı; bekleniyor");handler.postDelayed(this::attackTick,1800);return;}
      JSONObject b=game.optJSONObject("battle");
      if(b!=null){
        if(!b.optBoolean("own")){attackBusy=false;status.setText("Başkasının dövüşü; bekleniyor");handler.postDelayed(this::attackTick,1500);return;}
        if(b.optBoolean("dead")){attackRunning=false;attackBusy=false;stopService(new Intent(this,AttackService.class));status.setText("Karakter yenildi; saldırı durdu");return;}
        if(b.optBoolean("ended")){
          String fight=b.optString("id");if(!fight.equals(attackFight)){attackFight=fight;attackKills++;}
          boolean continueHunting=!(attackKillLimit>0&&attackKills>=attackKillLimit);
          attackAfterFight(continueHunting,0);return;
        }
        if(attackPotionTick(game,b))return;
        if(!b.optBoolean("ready")||b.optBoolean("blocked")||android.os.SystemClock.elapsedRealtime()-lastAttackHit<900){attackBusy=false;handler.postDelayed(this::attackTick,450);return;}
        if(b.optBoolean("mageMode")){try{runBridge("combat:magicMode",new JSONObject().put("fight",b.optString("id")).put("enabled",false),r->{attackBusy=false;handler.postDelayed(this::attackTick,600);});}catch(Exception e){attackBusy=false;handler.postDelayed(this::attackTick,1000);}return;}
        JSONArray can=b.optJSONArray("canAttack"),seq=b.optJSONArray("comboSequence");int step=b.optInt("comboStep",-1),direction=0;
        if(seq!=null&&step>=0&&step<seq.length()){int d=seq.optInt(step,0);if(d>=1&&d<=3&&can!=null&&can.optBoolean(d-1))direction=d;}
        if(direction==0&&can!=null)for(int i=0;i<Math.min(3,can.length());i++)if(can.optBoolean(i)){direction=i+1;break;}
        if(direction==0){attackBusy=false;handler.postDelayed(this::attackTick,500);return;}
        final int hitDirection=direction;try{runBridge("combat:attack",new JSONObject().put("fight",b.optString("id")).put("direction",hitDirection),r->{attackBusy=false;if(r.optBoolean("ok")){lastAttackHit=android.os.SystemClock.elapsedRealtime();status.setText("Vuruş: "+(hitDirection==1?"Yukarı":hitDirection==2?"Orta":"Aşağı")+" • "+attackKills+" kesim");}handler.postDelayed(this::attackTick,650);});}catch(Exception e){attackBusy=false;handler.postDelayed(this::attackTick,1000);}return;
      }
      if("battle".equals(game.optString("scene"))){attackBusy=false;handler.postDelayed(this::attackTick,900);return;}
      if(!"hunt".equals(game.optString("scene"))){attackBusy=false;handler.postDelayed(this::attackTick,1400);return;}
      runBridge("combat:listAll",new JSONObject(),list->{
        if(!attackRunning){attackBusy=false;return;}JSONArray rows=list.optJSONArray("rows");JSONObject candidate=null,target=null;
        if(rows!=null)for(int i=0;i<rows.length();i++){JSONObject row=rows.optJSONObject(i);if(row==null||row.optBoolean("busy")||row.optBoolean("hidden")||!row.optBoolean("visible")||!row.optBoolean("rendered")||attackUsed.contains(row.optString("id")))continue;JSONObject t=attackTargetFor(row);if(t!=null){candidate=row;target=t;break;}}
        if(candidate!=null&&target!=null){
          final JSONObject chosenCandidate=candidate,chosenTarget=target;
          try{JSONArray targetIds=new JSONArray();if(!chosenTarget.optString("artikulId").isEmpty())targetIds.put(chosenTarget.optString("artikulId"));JSONObject match=new JSONObject().put("name",chosenTarget.optString("name")).put("level",chosenTarget.optInt("level")).put("sk",chosenTarget.optString("sk")).put("ids",targetIds);JSONObject p=new JSONObject().put("id",chosenCandidate.optString("id")).put("target",match);
            runBridge("combat:hunt",p,r->{attackBusy=false;if(r.optBoolean("ok")){attackUsed.add(chosenCandidate.optString("id"));status.setText("Saldırılıyor: "+chosenCandidate.optString("name"));}else status.setText(r.optString("reason",r.optString("error",r.optBoolean("wait")?"Hedefin görünür/seçilebilir olması bekleniyor":"Hedef bekleniyor")));handler.postDelayed(this::attackTick,r.optBoolean("ok")?1600:650);});
          }catch(Exception e){attackBusy=false;handler.postDelayed(this::attackTick,1000);}return;
        }
        try{runBridge("combat:scan",new JSONObject().put("xDirection",attackScanDirection),move->{attackBusy=false;attackScanDirection=move.optInt("xDirection",attackScanDirection);status.setText("Kayıtlı hedef aranıyor...");handler.postDelayed(this::attackTick,move.optBoolean("moved")?900:1500);});}catch(Exception e){attackBusy=false;handler.postDelayed(this::attackTick,1200);}
      });
    });
  }
  void tick(){if(!running||busy)return;busy=true;runBridge("combat:state",new JSONObject(),game->{
    if(!running){busy=false;return;}
    if(game.has("error")){busy=false;status.setText("Savunma kontrolü yapılamadı; bekleniyor");handler.postDelayed(this::tick,3000);return;}
    JSONObject battle=game.optJSONObject("battle");
    if(battle==null){
      if("battle".equals(game.optString("scene"))){busy=false;status.setText("Dövüş ekranı bulundu; savunma hazırlanıyor");handler.postDelayed(this::tick,1500);return;}
      defenseFight="";busy=false;gatherTick();return;}
    if(game.optBoolean("captcha")){running=false;busy=false;stopService(new Intent(this,GatherService.class));status.setText("Doğrulama: kendin tamamla, sonra başlat");notifyVerification();return;}
    if(!battle.optBoolean("own")){busy=false;status.setText("Savaş izleniyor; otomatik vuruş yok");handler.postDelayed(this::tick,1500);return;}
    if(battle.optBoolean("dead")){running=false;busy=false;stopService(new Intent(this,GatherService.class));status.setText("Savaşta yenildin; bot durdu");return;}
    if(battle.optBoolean("ended")){runBridge("combat:return",new JSONObject(),r->{busy=false;if(running){status.setText(r.optBoolean("ok")?"Savaş bitti; avlanmaya dönülüyor":"Savaş bitti; avlanma alanı bekleniyor");handler.postDelayed(this::tick,2000);}});return;}
    String id=battle.optString("id");if(!id.equals(defenseFight)){defenseFight=id;defenseStep=0;lastDefenseHit=0;}
    if(battle.optBoolean("blocked")||!battle.optBoolean("ready")||android.os.SystemClock.elapsedRealtime()-lastDefenseHit<1200){busy=false;status.setText("Savunma: vuruş bekleniyor");handler.postDelayed(this::tick,800);return;}
    if(battle.optBoolean("mageMode")){try{JSONObject p=new JSONObject().put("fight",id).put("enabled",false);runBridge("combat:magicMode",p,r->{busy=false;if(running)handler.postDelayed(this::tick,1000);});}catch(Exception e){busy=false;handler.postDelayed(this::tick,2000);}return;}
    try{int direction=defenseStep%3+1;JSONObject p=new JSONObject().put("fight",id).put("direction",direction);runBridge("combat:attack",p,r->{busy=false;if(!running)return;if(r.optBoolean("ok")){lastDefenseHit=android.os.SystemClock.elapsedRealtime();defenseStep=(defenseStep+1)%3;status.setText("Savunma: "+(direction==1?"Üst":direction==2?"Orta":"Alt")+" vuruş");}else status.setText(r.optString("reason","Savunma: vuruş bekleniyor"));handler.postDelayed(this::tick,1000);});}catch(Exception e){busy=false;handler.postDelayed(this::tick,2000);}
  });}
  void gatherTick(){if(!running||busy)return;busy=true;runBridge("state",new JSONObject(),s->{if(!running){busy=false;return;}if(s.optBoolean("captcha")){running=false;busy=false;stopService(new Intent(this,GatherService.class));status.setText("Doğrulama: kendin tamamla, sonra başlat");notifyVerification();return;}if(s.optBoolean("finished")){runBridge("closeFailure",new JSONObject(),r->{busy=false;if(!running)return;if(r.optBoolean("ok"))status.setText("Toplama penceresi kapatıldı; devam ediliyor");else status.setText("Toplama penceresi bekleniyor");handler.postDelayed(this::tick,1500);});return;}if(!s.optBoolean("ready")){busy=false;status.setText(s.optString("reason","Toplama sürüyor veya bekleniyor"));handler.postDelayed(this::tick,3000);return;}try{JSONObject p=new JSONObject();p.put("ids",ids);p.put("used",used);runBridge("start",p,r->{busy=false;if(r.optBoolean("ok")){used.put(r.optString("num"));status.setText("Toplanıyor: "+r.optString("name"));if(running)handler.postDelayed(this::tick,3000);}
      else if(running){busy=true;try{JSONObject args=new JSONObject().put("xDirection",scanDirection);runBridge("scan",args,move->{busy=false;if(!running)return;scanDirection=move.optInt("xDirection",scanDirection);long now=android.os.SystemClock.elapsedRealtime();if((move.optBoolean("wrapped")||move.optBoolean("stationary"))&&now-lastUsedReset>=30000){used=new JSONArray();lastUsedReset=now;}status.setText(move.optBoolean("moved")?"Harita taranıyor; kaynak aranıyor":"Kaynak bekleniyor");handler.postDelayed(this::tick,move.optBoolean("moved")?1500:3000);});}catch(Exception e){busy=false;handler.postDelayed(this::tick,3000);}}});}catch(Exception e){busy=false;running=false;stopService(new Intent(this,GatherService.class));status.setText("Hata: "+e.getMessage());}});}
  @Override protected void onPause(){try{CookieManager.getInstance().flush();}catch(Exception ignored){}super.onPause();}
  @Override protected void onDestroy(){running=false;attackRunning=false;attackScanning=false;handler.removeCallbacksAndMessages(null);stopService(new Intent(this,GatherService.class));stopService(new Intent(this,AttackService.class));super.onDestroy();}
  @Override public void onBackPressed(){if(web.canGoBack())web.goBack();else if(windows.size()>1)closeWindow(web);else super.onBackPressed();}
}

package com.dwariummobil.app;

import android.app.*;
import android.content.*;
import android.os.*;

public class GatherService extends Service {
  private PowerManager.WakeLock lock;
  @Override public void onCreate(){
    super.onCreate();
    NotificationManager manager=(NotificationManager)getSystemService(NOTIFICATION_SERVICE);
    manager.createNotificationChannel(new NotificationChannel("gathering","Kaynak toplama",NotificationManager.IMPORTANCE_LOW));
    Intent open=new Intent(this,MainActivity.class).setFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP|Intent.FLAG_ACTIVITY_SINGLE_TOP);
    PendingIntent pending=PendingIntent.getActivity(this,1,open,PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);
    Notification notification=new Notification.Builder(this,"gathering")
        .setSmallIcon(android.R.drawable.ic_popup_sync).setContentTitle("Dwarium Mobil çalışıyor")
        .setContentText("Kaynak toplama açık. Durdurmak için uygulamayı aç.")
        .setContentIntent(pending).setOngoing(true).build();
    startForeground(2001,notification);
    PowerManager power=(PowerManager)getSystemService(POWER_SERVICE);
    lock=power.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK,"DwariumMobil:Gathering");
    lock.acquire(6*60*60*1000L);
  }
  @Override public int onStartCommand(Intent intent,int flags,int startId){return START_NOT_STICKY;}
  @Override public void onDestroy(){if(lock!=null&&lock.isHeld())lock.release();super.onDestroy();}
  @Override public IBinder onBind(Intent intent){return null;}
}

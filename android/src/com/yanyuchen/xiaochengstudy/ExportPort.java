package com.yanyuchen.xiaochengstudy;

import android.app.AlertDialog;
import android.content.ClipData;
import android.content.Intent;
import android.net.Uri;
import android.util.Base64;
import android.webkit.WebMessage;
import android.webkit.WebMessagePort;
import java.io.IOException;
import java.io.OutputStream;
import java.util.Locale;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.json.JSONObject;

// The only native capability is a write to a freshly user-selected SAF document.
// Handshake: {name,size} -> next -> data:base64 -> next ... -> end -> saved.
final class ExportPort extends WebMessagePort.WebMessageCallback {
    static final int CREATE = 1002;
    private final MainActivity activity;
    private final WebMessagePort port;
    private final ExecutorService io=Executors.newSingleThreadExecutor();
    private boolean closed, choosing, waiting;
    private long remaining;
    private String type;
    private Uri destination;
    private OutputStream output; // IO thread only

    ExportPort(MainActivity a, WebMessagePort p) {
        activity=a;
        port=p;
        p.setWebMessageCallback(this);
    }
    private void send(String message){
        if (!closed) port.postMessage(new WebMessage(message));
    }
    private void closeStream() {
        OutputStream old=output;
        output=null;
        if(old!=null)try { old.close(); } catch(IOException ignored) {}
    }
    void close() {
        closed=true;
        port.close();
        io.execute(this::closeStream);
        io.shutdown();
    }
    private void fail(){
        if(closed)return;
        destination=null;
        waiting=false;
        io.execute(this::closeStream);
        send("error");
    }
    private void ready(){
        if(closed||destination==null)return;
        waiting=true;
        send("next");
    }
    private static String mime(String name) {
        String lower=name.toLowerCase(Locale.ROOT);
        if(lower.endsWith(".study"))return "application/octet-stream";
        if(lower.endsWith(".ics"))return "text/calendar";
        if(lower.endsWith(".docx"))return "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
        if(lower.endsWith(".doc"))return "application/msword";
        if(lower.endsWith(".pdf"))return "application/pdf";
        if(lower.endsWith(".txt"))return "text/plain";
        if(lower.endsWith(".md")||lower.endsWith(".markdown"))return "text/markdown";
        throw new IllegalArgumentException();
    }
    @Override public void onMessage(WebMessagePort ignored,WebMessage message) {
        if(closed)return;
        String data=message.getData();
        if("abort".equals(data)){choosing=false;fail();return;}
        if(choosing||data==null){send("error");return;}
        if(destination==null) {
            try {
                if(data.length()>2048)throw new IllegalArgumentException();
                JSONObject meta=new JSONObject(data);
                String name=meta.getString("name");
                remaining=meta.getLong("size");
                if(name.length()>255||name.contains("/")||name.contains("\\")||name.matches(".*[\\p{Cntrl}\\p{Cf}].*")
                        ||remaining<=0||remaining>2147483648L)throw new IllegalArgumentException();
                type=mime(name);
                choosing=true;
                activity.startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT)
                    .addCategory(Intent.CATEGORY_OPENABLE).setType(type).putExtra(Intent.EXTRA_TITLE,name),CREATE);
            }catch(Exception ex){choosing=false;fail();}
            return;
        }
        if(!waiting){fail();return;}
        waiting=false;
        if("end".equals(data)&&remaining==0) {
            io.execute(()->{
                try {
                    output.close();
                    output=null;
                    activity.runOnUiThread(this::saved);
                } catch(Exception ex){ activity.runOnUiThread(this::fail); }
            });
        }else if(data.startsWith("data:")&&data.length()<=65541){
            io.execute(()->{
                try {
                    byte[] bytes=Base64.decode(data.substring(5),Base64.NO_WRAP);
                    if(bytes.length==0||bytes.length>remaining)throw new IOException();
                    output.write(bytes);
                    remaining-=bytes.length;
                    activity.runOnUiThread(this::ready);
                } catch(Exception ex){activity.runOnUiThread(this::fail);}
            });
        }else fail();
    }
    void chosen(Uri uri) {
        if(!choosing||closed)return;
        choosing=false;
        if(uri==null){send("cancelled");return;}
        destination=uri;
        io.execute(()->{
            try{
                output=activity.getContentResolver().openOutputStream(uri,"w");
                if(output==null)throw new IOException();
                activity.runOnUiThread(this::ready);
            }catch(Exception ex){activity.runOnUiThread(this::fail);}
        });
    }
    private void saved(){
        if(closed||destination==null)return;
        final Uri uri=destination;
        final String mime=type;
        destination=null;
        send("saved");
        if(activity.isFinishing())return;
        new AlertDialog.Builder(activity).setTitle("文件已保存")
          .setMessage("分享会将整个文件交给你选择的应用。备份可能包含教材和个人学习记录。")
          .setNegativeButton("完成",null).setPositiveButton("选择分享应用",(dialog,which)->{
              Intent share=new Intent(Intent.ACTION_SEND).setType(mime).putExtra(Intent.EXTRA_STREAM,uri)
                  .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
              share.setClipData(ClipData.newRawUri("学习文件",uri));
              try {activity.startActivity(Intent.createChooser(share,"分享文件"));}
              catch(RuntimeException ex){activity.notice("分享失败，可在系统文件管理中找到已保存文件");}
          }).show();
    }
}

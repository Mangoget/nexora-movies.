package com.nexora.admin;
import android.app.Activity; import android.os.Bundle; import android.webkit.*; import android.content.Intent; import android.net.Uri; import android.view.KeyEvent;
public class MainActivity extends Activity {
 private WebView web; private static final String HOST="nexora-movies.nexoraflix.workers.dev";
 public void onCreate(Bundle b){super.onCreate(b); web=new WebView(this); setContentView(web);
 CookieManager.getInstance().setAcceptCookie(true); CookieManager.getInstance().setAcceptThirdPartyCookies(web,false);
 WebSettings s=web.getSettings(); s.setJavaScriptEnabled(true); s.setDomStorageEnabled(true); s.setDatabaseEnabled(true);
 web.setWebChromeClient(new WebChromeClient()); web.setWebViewClient(new WebViewClient(){
 public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r){Uri u=r.getUrl(); if("https".equals(u.getScheme())&&HOST.equals(u.getHost())) return false; startActivity(new Intent(Intent.ACTION_VIEW,u)); return true;}
 }); web.loadUrl("https://"+HOST+"/admin.html"); }
 public boolean onKeyDown(int k, KeyEvent e){if(k==KeyEvent.KEYCODE_BACK&&web.canGoBack()){web.goBack();return true;}return super.onKeyDown(k,e);}
 protected void onDestroy(){if(web!=null)web.destroy();super.onDestroy();}
}
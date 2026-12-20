
package com.nexora.admin;

import android.app.Activity;
import android.os.Bundle;
import android.os.Build;
import android.webkit.*;
import android.content.Intent;
import android.net.Uri;
import android.view.KeyEvent;
import android.view.View;
import android.view.Window;
import android.graphics.Color;
import android.view.WindowInsets;

public class MainActivity extends Activity {

    private WebView web;

    private static final String HOST =
            "nexora-movies.nexoraflix.workers.dev";

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);

        Window window = getWindow();

        window.setStatusBarColor(Color.rgb(11, 11, 13));
        window.setNavigationBarColor(Color.rgb(11, 11, 13));

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            window.setNavigationBarContrastEnforced(false);
        }

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {

            window.setDecorFitsSystemWindows(false);

        }

        web = new WebView(this);
        web.setBackgroundColor(Color.rgb(11, 11, 13));
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {

            web.setOnApplyWindowInsetsListener(
                new View.OnApplyWindowInsetsListener() {

                    @Override
                    public WindowInsets onApplyWindowInsets(
                            View view, WindowInsets insets) {

                        android.graphics.Insets bars =
                                insets.getInsets(
                                    WindowInsets.Type.systemBars()
                                    | WindowInsets.Type.displayCutout()
                                );

                        view.setPadding(
                                bars.left,
                                bars.top,
                                bars.right,
                                bars.bottom
                        );

                        return insets;
                    }
                }
            );
        }

        setContentView(web);

        CookieManager cookies = CookieManager.getInstance();
        cookies.setAcceptCookie(true);
        cookies.setAcceptThirdPartyCookies(web, false);

        WebSettings s = web.getSettings();

        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setTextZoom(100);
        s.setUseWideViewPort(true);
        s.setLoadWithOverviewMode(false);
        s.setSupportZoom(false);
        s.setBuiltInZoomControls(false);
        s.setDisplayZoomControls(false);

        web.setWebChromeClient(new WebChromeClient());

        web.setWebViewClient(new WebViewClient() {

            @Override
            public boolean shouldOverrideUrlLoading(
                    WebView v, WebResourceRequest r) {

                Uri u = r.getUrl();

                if ("https".equals(u.getScheme())
                        && HOST.equals(u.getHost())) {
                    return false;
                }

                startActivity(
                    new Intent(Intent.ACTION_VIEW, u)
                );

                return true;
            }
        });

        web.loadUrl("https://" + HOST + "/admin.html");
    }

    @Override
    public boolean onKeyDown(int keyCode, KeyEvent event) {

        if (keyCode == KeyEvent.KEYCODE_BACK
                && web != null
                && web.canGoBack()) {

            web.goBack();
            return true;
        }

        return super.onKeyDown(keyCode, event);
    }

    @Override
    protected void onDestroy() {

        if (web != null) {
            web.stopLoading();
            web.destroy();
            web = null;
        }

        super.onDestroy();
    }
}

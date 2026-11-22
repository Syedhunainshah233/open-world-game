package com.syedtechdevelopers.karachimafia;

import android.os.CancellationSignal;

import androidx.annotation.NonNull;
import androidx.core.content.ContextCompat;
import androidx.credentials.ClearCredentialStateRequest;
import androidx.credentials.Credential;
import androidx.credentials.CredentialManager;
import androidx.credentials.CredentialManagerCallback;
import androidx.credentials.CustomCredential;
import androidx.credentials.GetCredentialRequest;
import androidx.credentials.GetCredentialResponse;
import androidx.credentials.exceptions.ClearCredentialException;
import androidx.credentials.exceptions.GetCredentialCancellationException;
import androidx.credentials.exceptions.GetCredentialException;
import androidx.credentials.exceptions.NoCredentialException;

import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption;
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential;

import org.json.JSONObject;

import java.util.concurrent.Executor;

/** Google Sign-In with Credential Manager. Sends the result to the game as KM.onSignIn(json, error). */
class SignInHelper {

    private final MainActivity act;
    private final CredentialManager manager;
    private final Executor executor;

    SignInHelper(MainActivity act) {
        this.act = act;
        this.manager = CredentialManager.create(act);
        this.executor = ContextCompat.getMainExecutor(act);
    }

    void signIn() {
        GetSignInWithGoogleOption option = new GetSignInWithGoogleOption.Builder(BuildConfig.WEB_CLIENT_ID).build();
        GetCredentialRequest request = new GetCredentialRequest.Builder().addCredentialOption(option).build();
        manager.getCredentialAsync(act, request, new CancellationSignal(), executor,
                new CredentialManagerCallback<GetCredentialResponse, GetCredentialException>() {
                    @Override
                    public void onResult(GetCredentialResponse response) {
                        handle(response.getCredential());
                    }

                    @Override
                    public void onError(@NonNull GetCredentialException e) {
                        String msg;
                        if (e instanceof GetCredentialCancellationException) msg = "";
                        else if (e instanceof NoCredentialException) msg = "Phone mein koi Google account nahi mila.";
                        else msg = "Login nahi ho saka. Internet check karein aur dobara koshish karein.";
                        send(null, msg);
                    }
                });
    }

    private void handle(Credential credential) {
        if (credential instanceof CustomCredential
                && GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL.equals(credential.getType())) {
            try {
                GoogleIdTokenCredential g = GoogleIdTokenCredential.createFrom(credential.getData());
                JSONObject o = new JSONObject();
                o.put("name", g.getDisplayName() == null ? "" : g.getDisplayName());
                o.put("email", g.getId());
                o.put("photo", g.getProfilePictureUri() == null ? "" : g.getProfilePictureUri().toString());
                send(o.toString(), "");
            } catch (Exception e) {
                send(null, "Login ka jawab samajh nahi aaya.");
            }
        } else {
            send(null, "Login nahi ho saka.");
        }
    }

    private void send(String json, String error) {
        act.callJs("KM.onSignIn(" + (json == null ? "null" : MainActivity.q(json)) + "," + MainActivity.q(error) + ")");
    }

    void signOut() {
        manager.clearCredentialStateAsync(new ClearCredentialStateRequest(), new CancellationSignal(), executor,
                new CredentialManagerCallback<Void, ClearCredentialException>() {
                    @Override
                    public void onResult(Void result) {
                    }

                    @Override
                    public void onError(@NonNull ClearCredentialException e) {
                    }
                });
    }
}

// The C surface of the iOS viewer library (DrsCore.xcframework): what the React Native app's
// Objective-C module calls. The iOS form of platform/android/drs_jni.cpp's viewer half — plain C so
// the app never sees a C++ type from the core.
//
// Viewer only. iOS lets no app capture the whole screen or control other apps, so there is no
// hosting here.
//
// Threads: every call returns promptly except drs_disconnect(), which joins the session's render
// thread. Events arrive on core threads through the function given to drs_init(); the receiver
// must hop to its own thread and must not call back in synchronously.

#ifndef DRS_IOS_H
#define DRS_IOS_H

#include <stdbool.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

// `type` is "state", "stats", "error" or "permissions"; `json` its payload. Both are valid for the
// duration of the call only.
typedef void (*drs_event_fn)(void* context, int64_t session, const char* type, const char* json);

// Once, before anything else. `home` becomes HOME (the app's sandbox), so the device key, address
// and known peers live in the app's private storage. `ca_bundle` is a PEM file of trusted roots
// shipped in the app bundle; wss:// rendezvous is verified against it. Returns a malloc'd JSON
// string {"addressId","fingerprint","problem"} the caller frees with drs_free().
char* drs_init(const char* home, const char* ca_bundle, drs_event_fn on_event, void* context);

// Starts a viewer session. `ice` is a flat array of (url, username, credential) triples, `ice_count`
// its length. Returns a handle (> 0), or 0 when the session could not even be created; progress
// arrives as events.
int64_t drs_connect(const char* target, bool request_control, const char* server,
                    const char* server_name, const char* const* ice, int ice_count,
                    bool allow_relay);
void drs_disconnect(int64_t session);

// `layer` is a CALayer* to draw into, or NULL to detach. Retained by the library.
void drs_set_layer(int64_t session, void* layer);

// Input, positions normalised to the remote desktop (0..1). button: 0 left, 1 right, 2 middle.
void drs_pointer_move(int64_t session, double x, double y);
void drs_pointer_button(int64_t session, int button, bool down);
void drs_scroll(int64_t session, double dx, double dy);
void drs_key(int64_t session, int hid_usage, bool down);
void drs_type_text(int64_t session, const char* utf8);

void drs_free(char* p);

#ifdef __cplusplus
}
#endif

#endif // DRS_IOS_H

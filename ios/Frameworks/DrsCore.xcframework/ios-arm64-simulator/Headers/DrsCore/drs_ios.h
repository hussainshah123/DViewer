// The C surface of the iOS viewer library (DrsCore.xcframework): what the React Native app's
// Objective-C module calls. The iOS form of platform/android/drs_jni.cpp's viewer half — plain C so
// the app never sees a C++ type from the core.
//
// Viewing, plus a view-only host for the app's ReplayKit broadcast upload extension: iOS lets no
// app control other apps, so an iPhone can be watched but never driven.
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

// ---- hosting: the broadcast upload extension only ------------------------------------------------
//
// Registers this device's address with the rendezvous server and waits for viewers. Every viewer
// raises a "consent" event ({"address","fingerprint"}); nothing is shared until drs_host_answer()
// says yes, and that answer must come from the person holding the phone. "indicator"
// ({"active","address"}) says when a viewer is watching. View only: control is never granted.
// Returns a handle (> 0), or 0 when hosting could not start.
int64_t drs_host_start(const char* server, const char* server_name, const char* const* ice,
                       int ice_count, bool allow_relay);
void drs_host_answer(int64_t host, bool allow);
// Refuses the open request with `reason`, which the viewer is shown. Used by the app's lobby: it
// never lets anyone in, it only tells them the iPhone is starting its broadcast.
void drs_host_decline(int64_t host, const char* reason);
void drs_host_stop(void);

// One video sample from RPBroadcastSampleHandler, as its CVPixelBufferRef (NV12, 420f or 420v).
// Not retained past the call.
void drs_host_push_pixel_buffer(void* pixel_buffer);

// Diagnostics. Mirrors the core's log into a file as well as the unified log (`path` NULL stops):
// a broadcast extension's unified log cannot be read without root on the Mac, a file in its App
// Group can (devicectl). drs_log() adds one line of the caller's own under component "ios".
void drs_set_log_file(const char* path);
void drs_log(const char* message);

void drs_free(char* p);

#ifdef __cplusplus
}
#endif

#endif // DRS_IOS_H

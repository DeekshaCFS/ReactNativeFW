# Add project specific ProGuard rules here.
# By default, the flags in this file are appended to flags specified
# in /usr/local/Cellar/android-sdk/24.3.3/tools/proguard/proguard-android.txt
# You can edit the include path and order by changing the proguardFiles
# directive in build.gradle.
#
# For more details, see
#   http://developer.android.com/guide/developing/tools/proguard.html

# Add any project specific keep options here:

# react-native-config reads BuildConfig fields by reflection.
-keep class com.fieldwebapp.BuildConfig { *; }

# Razorpay checkout (WebView bridge and reflective payment callbacks).
-keepclassmembers class * { @android.webkit.JavascriptInterface <methods>; }
-keepattributes JavascriptInterface, *Annotation*
-dontwarn com.razorpay.**
-keep class com.razorpay.** { *; }
-optimizations !method/inlining/*
-keepclasseswithmembers class * { public void onPayment*(...); }

# react-native-pdf: native PDFium code looks these classes up by name.
-keep class com.shockwave.** { *; }
-keep class io.legere.** { *; }

# react-native-device-info looks up the install referrer by reflection.
-keep class com.android.installreferrer.** { *; }

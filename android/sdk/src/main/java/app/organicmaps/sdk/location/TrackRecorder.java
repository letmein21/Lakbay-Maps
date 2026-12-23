package app.organicmaps.sdk.location;

public class TrackRecorder
{
  public static native void nativeStartTrackRecording();

  public static native void nativeStopTrackRecording();

  public static native long nativeSaveTrackRecordingWithName(String name);

  public static native double[] nativeRideSamples(long trackId);

  public static native String nativeRideMap(double west, double south, double east, double north, int token);

  public static native boolean nativeIsTrackRecordingEmpty();

  public static native boolean nativeIsTrackRecordingEnabled();
}

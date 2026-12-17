import { Image } from 'expo-image';
import { StyleSheet } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import {
  clampImagePan,
  clampImageScale,
  DOUBLE_TAP_IMAGE_SCALE,
  MIN_IMAGE_SCALE,
} from '../zoomable-image.models';

// The image is laid out with contentFit "contain", so scale 1 shows the whole picture.
// Pinch zooms in from there, and pan is only useful once the image is larger than the screen.
export function ZoomableImage({ uri, label }: { uri: string; label: string }) {
  const scale = useSharedValue(MIN_IMAGE_SCALE);
  const savedScale = useSharedValue(MIN_IMAGE_SCALE);
  const translateX = useSharedValue(0);
  const translateY = useSharedValue(0);
  const savedTranslateX = useSharedValue(0);
  const savedTranslateY = useSharedValue(0);
  const width = useSharedValue(0);
  const height = useSharedValue(0);

  const pinch = Gesture.Pinch()
    .onUpdate((event) => {
      scale.value = clampImageScale(savedScale.value * event.scale);
    })
    .onEnd(() => {
      savedScale.value = scale.value;

      if (scale.value <= MIN_IMAGE_SCALE) {
        translateX.value = withTiming(0);
        translateY.value = withTiming(0);
        savedTranslateX.value = 0;
        savedTranslateY.value = 0;
      }
    });

  const pan = Gesture.Pan()
    .onUpdate((event) => {
      if (scale.value <= MIN_IMAGE_SCALE) {
        return;
      }

      translateX.value = clampImagePan({
        translation: savedTranslateX.value + event.translationX,
        size: width.value,
        scale: scale.value,
      });
      translateY.value = clampImagePan({
        translation: savedTranslateY.value + event.translationY,
        size: height.value,
        scale: scale.value,
      });
    })
    .onEnd(() => {
      savedTranslateX.value = translateX.value;
      savedTranslateY.value = translateY.value;
    });

  const doubleTap = Gesture.Tap()
    .numberOfTaps(2)
    .onEnd(() => {
      if (scale.value > MIN_IMAGE_SCALE) {
        scale.value = withTiming(MIN_IMAGE_SCALE);
        savedScale.value = MIN_IMAGE_SCALE;
        translateX.value = withTiming(0);
        translateY.value = withTiming(0);
        savedTranslateX.value = 0;
        savedTranslateY.value = 0;
        return;
      }

      scale.value = withTiming(DOUBLE_TAP_IMAGE_SCALE);
      savedScale.value = DOUBLE_TAP_IMAGE_SCALE;
    });

  const gesture = Gesture.Exclusive(doubleTap, Gesture.Simultaneous(pinch, pan));

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: translateX.value },
      { translateY: translateY.value },
      { scale: scale.value },
    ],
  }));

  return (
    <GestureDetector gesture={gesture}>
      <Animated.View
        style={[styles.fill, animatedStyle]}
        onLayout={(event) => {
          width.value = event.nativeEvent.layout.width;
          height.value = event.nativeEvent.layout.height;
        }}
      >
        <Image
          source={{ uri }}
          style={styles.fill}
          contentFit="contain"
          accessibilityLabel={label}
          accessibilityIgnoresInvertColors
        />
      </Animated.View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  fill: {
    flex: 1,
    width: '100%',
  },
});

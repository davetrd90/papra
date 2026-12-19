import { Image } from 'expo-image';
import { StyleSheet, useWindowDimensions } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withDecay, withTiming } from 'react-native-reanimated';
import {
  clampImagePan,
  clampImageScale,
  DOUBLE_TAP_IMAGE_SCALE,
  MIN_IMAGE_SCALE,
} from '../zoomable-image.models';

// Scale 1 fits the whole photo. Pinch and double-tap zoom in, and one finger
// pans only after that. The recognizers run together so Android does not wait
// for a double-tap before it allows a pinch.
export function ZoomableImage({ uri, label }: { uri: string; label: string }) {
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const scale = useSharedValue(MIN_IMAGE_SCALE);
  const savedScale = useSharedValue(MIN_IMAGE_SCALE);
  const translateX = useSharedValue(0);
  const translateY = useSharedValue(0);
  const savedTranslateX = useSharedValue(0);
  const savedTranslateY = useSharedValue(0);
  const layoutWidth = useSharedValue(windowWidth);
  const layoutHeight = useSharedValue(windowHeight);

  const settle = () => {
    'worklet';
    const nextScale = clampImageScale(scale.value);
    const nextX = clampImagePan({
      translation: translateX.value,
      size: layoutWidth.value,
      scale: nextScale,
    });
    const nextY = clampImagePan({
      translation: translateY.value,
      size: layoutHeight.value,
      scale: nextScale,
    });
    scale.value = withTiming(nextScale);
    translateX.value = withTiming(nextX);
    translateY.value = withTiming(nextY);
    savedScale.value = nextScale;
    savedTranslateX.value = nextX;
    savedTranslateY.value = nextY;
  };

  const reset = () => {
    'worklet';
    scale.value = withTiming(MIN_IMAGE_SCALE);
    translateX.value = withTiming(0);
    translateY.value = withTiming(0);
    savedScale.value = MIN_IMAGE_SCALE;
    savedTranslateX.value = 0;
    savedTranslateY.value = 0;
  };

  const pinch = Gesture.Pinch()
    .onBegin(() => {
      savedScale.value = scale.value;
      savedTranslateX.value = translateX.value;
      savedTranslateY.value = translateY.value;
    })
    .onUpdate((event) => {
      const nextScale = clampImageScale(savedScale.value * event.scale);
      const ratio = savedScale.value === 0 ? 1 : nextScale / savedScale.value;
      const focalX = event.focalX - layoutWidth.value / 2;
      const focalY = event.focalY - layoutHeight.value / 2;
      scale.value = nextScale;
      translateX.value = clampImagePan({
        translation: savedTranslateX.value + (1 - ratio) * focalX,
        size: layoutWidth.value,
        scale: nextScale,
      });
      translateY.value = clampImagePan({
        translation: savedTranslateY.value + (1 - ratio) * focalY,
        size: layoutHeight.value,
        scale: nextScale,
      });
    })
    .onEnd(() => {
      if (scale.value <= MIN_IMAGE_SCALE + 0.01) {
        reset();
        return;
      }

      settle();
    });

  const pan = Gesture.Pan()
    .maxPointers(1)
    .minDistance(6)
    .onBegin(() => {
      savedTranslateX.value = translateX.value;
      savedTranslateY.value = translateY.value;
    })
    .onUpdate((event) => {
      if (scale.value <= MIN_IMAGE_SCALE) {
        return;
      }

      translateX.value = clampImagePan({
        translation: savedTranslateX.value + event.translationX,
        size: layoutWidth.value,
        scale: scale.value,
      });
      translateY.value = clampImagePan({
        translation: savedTranslateY.value + event.translationY,
        size: layoutHeight.value,
        scale: scale.value,
      });
    })
    .onEnd((event) => {
      if (scale.value <= MIN_IMAGE_SCALE) {
        return;
      }

      const limitX = ((scale.value - 1) * layoutWidth.value) / 2;
      const limitY = ((scale.value - 1) * layoutHeight.value) / 2;
      translateX.value = withDecay({ velocity: event.velocityX, clamp: [-limitX, limitX] });
      translateY.value = withDecay({ velocity: event.velocityY, clamp: [-limitY, limitY] });
    });

  const doubleTap = Gesture.Tap()
    .numberOfTaps(2)
    .maxDelay(280)
    .onEnd(() => {
      if (scale.value > MIN_IMAGE_SCALE + 0.05) {
        reset();
        return;
      }

      scale.value = withTiming(DOUBLE_TAP_IMAGE_SCALE);
      savedScale.value = DOUBLE_TAP_IMAGE_SCALE;
    });

  const gesture = Gesture.Simultaneous(pinch, pan, doubleTap);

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
        collapsable={false}
        style={styles.hitArea}
        onLayout={(event) => {
          layoutWidth.value = event.nativeEvent.layout.width;
          layoutHeight.value = event.nativeEvent.layout.height;
        }}
      >
        <Animated.View style={[styles.fill, animatedStyle]}>
          <Image
            source={{ uri }}
            style={styles.fill}
            contentFit="contain"
            pointerEvents="none"
            accessibilityLabel={label}
            accessibilityIgnoresInvertColors
          />
        </Animated.View>
      </Animated.View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  hitArea: {
    flex: 1,
    width: '100%',
    overflow: 'hidden',
  },
  fill: {
    flex: 1,
    width: '100%',
    height: '100%',
  },
});

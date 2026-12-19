import { StyleSheet, View } from 'react-native';

export function ReflectBackdrop() {
  return (
    <View pointerEvents="none" style={styles.canvas}>
      <View style={styles.sky} />
      <View style={styles.mist} />
      <View style={styles.nearHill} />
      <View style={styles.farHill} />
      <View style={styles.haze} />
    </View>
  );
}

const styles = StyleSheet.create({
  canvas: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: '#9eb8c6',
    overflow: 'hidden',
  },
  sky: {
    position: 'absolute',
    top: -120,
    left: -80,
    right: -40,
    height: 420,
    borderBottomLeftRadius: 280,
    borderBottomRightRadius: 340,
    backgroundColor: '#d5e4ea',
  },
  mist: {
    position: 'absolute',
    top: 250,
    left: -70,
    right: -30,
    height: 180,
    borderRadius: 200,
    backgroundColor: 'rgba(228, 230, 214, 0.82)',
  },
  farHill: {
    position: 'absolute',
    bottom: -30,
    left: -120,
    width: '78%',
    height: 360,
    borderTopLeftRadius: 280,
    borderTopRightRadius: 240,
    backgroundColor: '#9aa15f',
  },
  nearHill: {
    position: 'absolute',
    bottom: -80,
    right: -140,
    width: '82%',
    height: 300,
    borderTopLeftRadius: 260,
    borderTopRightRadius: 220,
    backgroundColor: '#6e7848',
  },
  haze: {
    position: 'absolute',
    bottom: 120,
    left: '8%',
    width: '84%',
    height: 90,
    borderRadius: 80,
    backgroundColor: 'rgba(244, 242, 226, 0.38)',
  },
});

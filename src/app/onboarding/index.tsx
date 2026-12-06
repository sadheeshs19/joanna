import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, Txt } from '@/components/ui';
import { Colors, Fonts } from '@/constants/theme';
import { track } from '@/lib/analytics';

export default function Welcome() {
  return (
    <SafeAreaView style={styles.root}>
      <StatusBar style="light" />
      <View style={styles.brand}>
        <Image source={require('@/assets/images/splash-icon.png')} style={styles.candle} accessibilityElementsHidden />
        <Text style={styles.name}>Joanna</Text>
        <Txt variant="small" color={Colors.moonSoft}>Bedtime prayer and Bible</Txt>
      </View>
      <Text style={styles.headline}>Fall asleep covered in prayer, for you and the people you love.</Text>
      <View style={{ gap: 14 }}>
        <Button title="Begin" kind="light" onPress={() => {
            track('setup_started');
            router.push('/onboarding/name');
          }} />
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push({ pathname: '/onboarding/account', params: { returning: '1' } })}
          style={{ minHeight: 44, alignItems: 'center', justifyContent: 'center' }}>
          <Txt variant="small" color={Colors.moon}>I already have an account</Txt>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.night, paddingHorizontal: 28, paddingVertical: 40, justifyContent: 'space-between' },
  brand: { alignItems: 'center', gap: 10, marginTop: 40 },
  // the three-flame candle sits in the middle of a square image with room around it
  candle: { width: 240, height: 240, marginTop: -50, marginBottom: -60 },
  name: { fontFamily: Fonts.serifMedium, fontSize: 40, color: Colors.moon },
  headline: { fontFamily: Fonts.serif, fontSize: 28, lineHeight: 38, color: Colors.moon, textAlign: 'center' },
});

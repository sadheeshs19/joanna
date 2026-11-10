import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, Txt } from '@/components/ui';
import { Colors, Fonts } from '@/constants/theme';

export default function Welcome() {
  return (
    <SafeAreaView style={styles.root}>
      <StatusBar style="light" />
      <View style={styles.brand}>
        <Text style={styles.moon} accessibilityElementsHidden>☾</Text>
        <Text style={styles.name}>Joanna</Text>
        <Txt variant="small" color={Colors.moonSoft}>Bedtime prayer and Bible</Txt>
      </View>
      <View style={{ gap: 16 }}>
        <Text style={styles.headline}>Fall asleep covered in prayer, for you and the people you love.</Text>
        <Txt color={Colors.moonSoft} style={{ textAlign: 'center' }}>
          Every night, Joanna speaks a prayer made for you, with your name and your family&apos;s names.
        </Txt>
      </View>
      <View style={{ gap: 14 }}>
        <Button title="Begin" kind="light" onPress={() => router.push('/onboarding/name')} />
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push({ pathname: '/onboarding/account', params: { returning: '1' } })}
          style={{ minHeight: 44, alignItems: 'center', justifyContent: 'center' }}>
          <Txt variant="small" color={Colors.moon}>I already have an account</Txt>
        </Pressable>
        <Text style={styles.meaning}>“God is gracious” · the meaning of Joanna</Text>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.night, paddingHorizontal: 28, paddingVertical: 40, justifyContent: 'space-between' },
  brand: { alignItems: 'center', gap: 10, marginTop: 40 },
  moon: { fontSize: 40, color: Colors.moonSoft },
  name: { fontFamily: Fonts.serifMedium, fontSize: 40, color: Colors.moon },
  headline: { fontFamily: Fonts.serif, fontSize: 26, lineHeight: 36, color: Colors.moon, textAlign: 'center' },
  meaning: { fontFamily: Fonts.serifItalic, fontSize: 13, color: Colors.moonSoft, textAlign: 'center' },
});

// Say Hello: one screen with your photo, your name, a line about you, and a button that changes the message.
import { useState } from 'react';
import { StatusBar } from 'expo-status-bar';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';

import { GREETINGS, countText, languageLine, messageFor, nextIndex } from './src/logic/greetings';

// TODO 4: your own name, and one line about you. To show your own photo, put a square .png or .jpg file in
// assets/ and change the file name in require(): the photo is part of the app, so it is required by path.
const ME = {
  name: 'Darshini.V',
  about: 'I am a student interested in technology and app development.',
  photo: require('./assets/avatar.png'),
};

// Until a function in src/logic/greetings.js is written, the screen shows its TODO line instead of a red error
// screen. You can leave this as it is.
function orTodo(fn, ...args) {
  try {
    return fn(...args);
  } catch (err) {
    if (/^TODO \d/.test(err.message)) return err.message;
    throw err;
  }
}

export default function App() {
  // TODO 5: keep two numbers in state with useState: the place of the greeting on show (it starts at 0)
  // and how many times the button was pressed (it starts at 0). Until then, these two stand in for them.
  const [index, setIndex] = useState(0);
  const [count, setCount] = useState(0);
  const greeting = GREETINGS[index];

  function sayHello() {
  setIndex(nextIndex(index, GREETINGS.length));
  setCount(count + 1);
}

  return (
    <SafeAreaProvider>
      <SafeAreaView style={styles.safe}>
        <ScrollView contentContainerStyle={styles.page}>
          {/* TODO 6: give the photo an accessibilityLabel that says what it shows, such as "Photo of Meera". */}
          <Image
  source={ME.photo}
  style={styles.photo}
  accessibilityLabel={`Photo of ${ME.name}`}
/>
          <Text style={styles.name} accessibilityRole="header">{ME.name}</Text>
          <Text style={styles.about}>{ME.about}</Text>
          <View style={styles.card}>
            {/* TODO 6: show messageFor(ME.name, greeting) here instead of the word alone, and add
                accessibilityLiveRegion="polite" so that screen readers read the new message out. */}
            <Text
  style={styles.message}
  accessibilityLiveRegion="polite"
>
  {orTodo(messageFor, ME.name, greeting)}
</Text>
            <Text style={styles.language}>{languageLine(greeting)}</Text>
          </View>
          <Pressable
            onPress={sayHello}
            accessibilityRole="button"
            style={({ pressed }) => [styles.button, pressed && styles.pressed]}
          >
            <Text style={styles.buttonText}>Say hello another way</Text>
          </Pressable>
          <Text style={styles.count}>{orTodo(countText, count)}</Text>
        </ScrollView>
        <StatusBar style="dark" />
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const TEAL = '#19685c';

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#fbf6ef' },
  page: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 14 },
  photo: { width: 148, height: 148, borderRadius: 74, borderWidth: 4, borderColor: '#ffffff' },
  name: { fontSize: 28, fontWeight: '700', color: '#1d2420', textAlign: 'center' },
  about: { fontSize: 16, lineHeight: 23, color: '#4a514d', textAlign: 'center', maxWidth: 340 },
  card: {
    alignSelf: 'stretch', alignItems: 'center', gap: 6, marginTop: 6, paddingVertical: 22, paddingHorizontal: 18,
    borderRadius: 18, backgroundColor: '#ffffff', borderWidth: 1, borderColor: '#eadfd2',
  },
  message: { fontSize: 24, fontWeight: '700', color: TEAL, textAlign: 'center' },
  language: { fontSize: 15, color: '#5d6561' },
  button: { alignSelf: 'stretch', alignItems: 'center', paddingVertical: 16, borderRadius: 14, backgroundColor: TEAL },
  pressed: { opacity: 0.75 },
  buttonText: { fontSize: 17, fontWeight: '600', color: '#ffffff' },
  count: { fontSize: 14, color: '#5d6561' },
});

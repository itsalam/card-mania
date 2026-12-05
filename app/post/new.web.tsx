import { Redirect } from 'expo-router'

// Posting is in the app for now (ITS-157); web has no profile Posts tab yet.
export default function NewPostWebRoute() {
  return <Redirect href="/" />
}

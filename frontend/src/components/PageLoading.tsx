// Shown for the moment it takes to download a page the first time it is opened
export default function PageLoading() {
  return (
    <div className="flex items-center justify-center h-64" role="status" aria-label="Loading">
      <div className="h-8 w-8 rounded-full border-2 border-[#6BAF92]/30 border-t-[#6BAF92] animate-spin" />
    </div>
  )
}

import { Card, CardContent, CardHeader, CardFooter } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"

export function ChartSkeleton() {
    return (
        <Card className="w-full relative overflow-hidden border-border shadow-sm rounded-3xl bg-card">
            {/* El periodo y el botón de filtros */}
            <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0 p-4 sm:p-6">
                <Skeleton className="h-10 flex-1 rounded-xl sm:w-72 sm:flex-none" />
                <Skeleton className="h-10 w-10 rounded-lg" />
            </CardHeader>

            <CardContent>
                {/* Main Chart Area */}
                <Skeleton className="w-full h-[400px] rounded-xl" />
            </CardContent>

            <CardFooter className="pt-6 border-t border-border block">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                    {/* Stats Summary Skeleton */}
                    <div className="flex items-center gap-4 p-4 rounded-2xl bg-muted">
                        <Skeleton className="h-10 w-10 rounded-full" />
                        <div className="space-y-2">
                            <Skeleton className="h-4 w-24" />
                            <Skeleton className="h-6 w-16" />
                        </div>
                    </div>
                </div>
            </CardFooter>
        </Card>
    )
}

import { AppLayout } from "@/components/layout/AppLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Train, ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function Transit() {
  return (
    <AppLayout>
      <div className="space-y-3">
        {/* Header + Link */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Train className="h-5 w-5 text-primary" />
            <h1 className="text-xl sm:text-2xl font-black uppercase tracking-tight text-foreground">
              Transit
            </h1>
          </div>
          <Button variant="outline" size="sm" asChild className="h-8">
            <a 
              href="https://www.transitchicago.com" 
              target="_blank" 
              rel="noopener noreferrer"
            >
              <ExternalLink className="h-4 w-4 sm:mr-1" />
              <span className="hidden sm:inline">CTA Website</span>
            </a>
          </Button>
        </div>

        {/* Embedded CTA Display */}
        <Card>
          <CardContent className="p-2 sm:p-3">
            <div className="w-full overflow-hidden border-2 border-foreground bg-background">
              <iframe
                src="https://www.transitchicago.com/diydisplay/?s1=59&n1=126+-+Jackson+%26+Racine&s2=436&n2=20+-+Madison+%26+Racine+&s3=40470&size=small&alerts=126,20,Blue&w=0&tto=n"
                title="CTA Live Arrivals"
                className="w-full min-h-[350px] sm:min-h-[400px] border-0"
              />
            </div>
          </CardContent>
        </Card>
      </div>
    </AppLayout>
  );
}
